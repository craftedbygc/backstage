/**
 * Checks that every `.d.ts` file a package ships only imports specifiers a
 * consumer can resolve:
 *
 * - relative imports must point at a shipped declaration file
 * - self-imports (`@unseenco/backstage/...`) must be subpaths the package
 *   `exports` with a `types` condition whose target exists
 * - any other bare import must be a Node built-in, a dependency or a peer
 *   dependency of the package
 *
 * It also rejects shipped test declarations (`*.test.d.ts`).
 *
 * Used by `devEnv/checkPublishedDeclarations.ts` (CI, after `yarn cli build`).
 */
import fs from 'fs'
import {builtinModules} from 'module'
import path from 'path'
import ts from 'typescript'

export type DeclarationProblem = {
  /** Path of the offending file, relative to the package root, with `/`. */
  file: string
  specifier?: string
  message: string
}

type PackageJson = {
  name: string
  exports?: Record<string, unknown>
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

/** Every module specifier a declaration file refers to. */
export function collectSpecifiers(fileName: string, text: string): string[] {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true)
  const out: string[] = []
  const addLiteral = (node: ts.Node | undefined) => {
    if (node && ts.isStringLiteralLike(node)) out.push(node.text)
  }
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addLiteral(node.moduleSpecifier)
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      addLiteral(node.moduleReference.expression)
    } else if (ts.isImportTypeNode(node)) {
      const arg = node.argument
      if (ts.isLiteralTypeNode(arg)) addLiteral(arg.literal)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  for (const ref of sf.typeReferenceDirectives) out.push(ref.fileName)
  return out
}

function packageNameOf(specifier: string): string {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

const builtins = new Set(builtinModules)

function isBuiltin(specifier: string): boolean {
  // `/// <reference types="node" />` in the Node-only dev-server entries:
  // a project that runs Vite or Node code has `@types/node`.
  if (specifier === 'node' || specifier.startsWith('node:')) return true
  return builtins.has(packageNameOf(specifier))
}

/** Finds the `types` target of a subpath export, following conditions. */
function findTypesTarget(entry: unknown): string | undefined {
  if (typeof entry === 'string') {
    return entry.endsWith('.d.ts') ? entry : undefined
  }
  if (entry && typeof entry === 'object') {
    const record = entry as Record<string, unknown>
    if (typeof record.types === 'string') return record.types
    for (const value of Object.values(record)) {
      const found = findTypesTarget(value)
      if (found) return found
    }
  }
  return undefined
}

/** Resolves `./sub` against `exports`, including `*` patterns. */
export function resolveExportTypes(
  exportsField: Record<string, unknown>,
  subpath: string,
): {found: boolean; types?: string} {
  if (subpath in exportsField) {
    return {found: true, types: findTypesTarget(exportsField[subpath])}
  }
  for (const [key, value] of Object.entries(exportsField)) {
    const star = key.indexOf('*')
    if (star === -1) continue
    const prefix = key.slice(0, star)
    const suffix = key.slice(star + 1)
    if (
      subpath.startsWith(prefix) &&
      subpath.endsWith(suffix) &&
      subpath.length >= key.length - 1
    ) {
      const match = subpath.slice(prefix.length, subpath.length - suffix.length)
      const types = findTypesTarget(value)
      return {found: true, types: types?.replace(/\*/g, match)}
    }
  }
  return {found: false}
}

function resolveRelativeDeclaration(fromFile: string, specifier: string) {
  const base = path.resolve(path.dirname(fromFile), specifier)
  const withoutJs = base.replace(/\.(m|c)?js$/, '')
  const candidates = [
    base,
    `${withoutJs}.d.ts`,
    `${withoutJs}.d.mts`,
    `${withoutJs}.d.cts`,
    path.join(base, 'index.d.ts'),
  ]
  return candidates.find(
    (candidate) =>
      /\.d\.(m|c)?ts$/.test(candidate) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile(),
  )
}

function listDeclarationFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listDeclarationFiles(full))
    else if (/\.d\.(m|c)?ts$/.test(entry.name)) out.push(full)
  }
  return out
}

/**
 * Checks the declarations under `<packageRoot>/<distDir>` against the
 * package's own `package.json`.
 */
export function checkPublishedDeclarations(
  packageRoot: string,
  distDir = 'dist',
): DeclarationProblem[] {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'),
  ) as PackageJson
  const exportsField = pkg.exports ?? {}
  const allowedPackages = new Set([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
  ])
  const problems: DeclarationProblem[] = []
  const rel = (abs: string) =>
    path.relative(packageRoot, abs).split(path.sep).join('/')

  // Every exported `types` target must exist.
  for (const [subpath, entry] of Object.entries(exportsField)) {
    if (subpath.includes('*')) continue
    const types = findTypesTarget(entry)
    if (types && !fs.existsSync(path.join(packageRoot, types))) {
      problems.push({
        file: 'package.json',
        specifier: subpath,
        message: `exports["${subpath}"].types points at ${types}, which does not exist`,
      })
    }
  }

  for (const file of listDeclarationFiles(path.join(packageRoot, distDir))) {
    if (/\.test\.d\.(m|c)?ts$/.test(file)) {
      problems.push({
        file: rel(file),
        message: 'test declaration file must not ship',
      })
      continue
    }
    const text = fs.readFileSync(file, 'utf8')
    for (const specifier of collectSpecifiers(file, text)) {
      if (specifier.startsWith('.')) {
        if (!resolveRelativeDeclaration(file, specifier)) {
          problems.push({
            file: rel(file),
            specifier,
            message: 'relative import has no shipped declaration file',
          })
        }
        continue
      }
      if (specifier === pkg.name || specifier.startsWith(`${pkg.name}/`)) {
        const subpath = '.' + specifier.slice(pkg.name.length)
        const {found, types} = resolveExportTypes(exportsField, subpath)
        if (!found) {
          problems.push({
            file: rel(file),
            specifier,
            message: `"${subpath}" is not in package.json exports`,
          })
        } else if (!types) {
          problems.push({
            file: rel(file),
            specifier,
            message: `exports["${subpath}"] has no types condition`,
          })
        } else if (!fs.existsSync(path.join(packageRoot, types))) {
          problems.push({
            file: rel(file),
            specifier,
            message: `exports["${subpath}"].types (${types}) does not exist`,
          })
        }
        continue
      }
      if (isBuiltin(specifier)) continue
      if (!allowedPackages.has(packageNameOf(specifier))) {
        problems.push({
          file: rel(file),
          specifier,
          message: `"${packageNameOf(
            specifier,
          )}" is not a dependency or peer dependency`,
        })
      }
    }
  }
  return problems
}

/**
 * Type-checks every exported `types` entry with `skipLibCheck: false`, the
 * way a strict consumer would. Diagnostics outside the package's own files
 * (for example in `@types/*` of the monorepo) are ignored.
 */
export function typecheckPublishedDeclarations(
  packageRoot: string,
): DeclarationProblem[] {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'),
  ) as PackageJson
  const roots: string[] = []
  for (const [subpath, entry] of Object.entries(pkg.exports ?? {})) {
    if (subpath.includes('*')) continue
    const types = findTypesTarget(entry)
    if (types) roots.push(path.join(packageRoot, types))
  }
  const program = ts.createProgram(roots, {
    strict: true,
    skipLibCheck: false,
    noEmit: true,
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2020.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    types: [],
  })
  const ownRoot = path.resolve(packageRoot) + path.sep
  const problems: DeclarationProblem[] = []
  for (const diagnostic of ts.getPreEmitDiagnostics(program)) {
    const file = diagnostic.file
    if (file && !path.resolve(file.fileName).startsWith(ownRoot)) continue
    const where =
      file && diagnostic.start !== undefined
        ? `:${file.getLineAndCharacterOfPosition(diagnostic.start).line + 1}`
        : ''
    problems.push({
      file: file
        ? path.relative(packageRoot, file.fileName).split(path.sep).join('/') +
          where
        : '(program)',
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
    })
  }
  return problems
}

export function formatProblems(problems: DeclarationProblem[]): string {
  return problems
    .map(
      (p) =>
        `${p.file}${p.specifier ? ` → '${p.specifier}'` : ''}: ${p.message}`,
    )
    .join('\n')
}
