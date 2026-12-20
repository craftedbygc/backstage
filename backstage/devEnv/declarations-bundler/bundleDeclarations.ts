/**
 * Bundles the `.d.ts` files of one or more published entry points with
 * rollup-plugin-dts, so that the published declarations never import a
 * monorepo-only specifier.
 *
 * Resolution rules, applied to every import found while bundling:
 *
 * - a subpath that `@unseenco/backstage` publishes in its `exports` stays an
 *   import (it is external), unless it is one of the entries of this bundle
 * - any other `@unseenco/backstage...` specifier (deep imports such as
 *   `@unseenco/backstage/sheets/BackstageSheet` or the private
 *   `@unseenco/backstage-shared/*`) is resolved through the `paths` of
 *   `tsconfig.base.json` to its emitted declaration file and inlined
 * - bare packages listed in `inlinePackages` (bundled into the JS, not
 *   dependencies of the published package) are inlined; every other bare
 *   package stays external
 */
import fs from 'fs'
import path from 'path'
import type {OutputChunk, Plugin} from 'rollup'
import {rollup} from 'rollup'
import dts from 'rollup-plugin-dts'
import ts from 'typescript'

const monorepoRoot = path.join(__dirname, '../../..')
const publishedPackageName = '@unseenco/backstage'

/** Packages bundled into our JS whose types must be inlined too. */
const inlinePackages = new Set(['immer'])

function readJson<T>(file: string): T {
  // tsconfig files may contain comments and trailing commas.
  const {config, error} = ts.parseConfigFileTextToJson(
    file,
    fs.readFileSync(file, 'utf8'),
  )
  if (error) throw new Error(`Cannot parse ${file}`)
  return config as T
}

/** `exports` subpaths of the published package, as specifiers. */
export function publicSpecifiers(): Set<string> {
  const pkg = readJson<{exports: Record<string, unknown>}>(
    path.join(monorepoRoot, 'packages/backstage/package.json'),
  )
  const out = new Set<string>()
  for (const key of Object.keys(pkg.exports)) {
    if (key.includes('*')) continue
    out.add(
      key === '.' ? publishedPackageName : publishedPackageName + key.slice(1),
    )
  }
  return out
}

type PathMapping = {prefix: string; suffix: string; target: string}

function readPathMappings(): PathMapping[] {
  const tsconfig = readJson<{
    compilerOptions: {paths: Record<string, string[]>}
  }>(path.join(monorepoRoot, 'tsconfig.base.json'))
  const mappings: PathMapping[] = []
  for (const [pattern, targets] of Object.entries(
    tsconfig.compilerOptions.paths,
  )) {
    const star = pattern.indexOf('*')
    mappings.push({
      prefix: star === -1 ? pattern : pattern.slice(0, star),
      suffix: star === -1 ? '' : pattern.slice(star + 1),
      target: targets[0],
    })
  }
  // Like TypeScript, prefer exact matches, then the longest prefix.
  return mappings.sort((a, b) => {
    const aExact = !a.target.includes('*')
    const bExact = !b.target.includes('*')
    if (aExact !== bExact) return aExact ? -1 : 1
    return b.prefix.length - a.prefix.length
  })
}

/**
 * Maps a source path from `tsconfig.base.json` to the declaration file the
 * build emitted for it.
 */
function sourceToDeclaration(sourcePath: string): string {
  const normalized = sourcePath.replace(/^\.\//, '').replace(/\.tsx?$/, '')
  const backstage = /^backstage\/([^/]+)\/src\/(.*)$/.exec(normalized)
  if (backstage) {
    return path.join(
      monorepoRoot,
      'backstage/.temp/declarations',
      backstage[1],
      'src',
      backstage[2],
    )
  }
  const pkg = /^packages\/([^/]+)\/src\/(.*)$/.exec(normalized)
  if (pkg) {
    return path.join(monorepoRoot, 'packages', pkg[1], 'dist', pkg[2])
  }
  return path.join(monorepoRoot, normalized)
}

function findDeclarationFile(base: string): string | undefined {
  return [`${base}.d.ts`, path.join(base, 'index.d.ts')].find((candidate) =>
    fs.existsSync(candidate),
  )
}

export function resolveMonorepoSpecifier(
  specifier: string,
  mappings = readPathMappings(),
): string | undefined {
  for (const mapping of mappings) {
    const exact = !mapping.target.includes('*')
    if (exact) {
      if (specifier !== mapping.prefix) continue
      return findDeclarationFile(sourceToDeclaration(mapping.target))
    }
    if (
      specifier.startsWith(mapping.prefix) &&
      specifier.endsWith(mapping.suffix) &&
      specifier.length >= mapping.prefix.length + mapping.suffix.length
    ) {
      const match = specifier.slice(
        mapping.prefix.length,
        specifier.length - mapping.suffix.length,
      )
      return findDeclarationFile(
        sourceToDeclaration(mapping.target.replace('*', match)),
      )
    }
  }
  return undefined
}

function isOwnNamespace(specifier: string) {
  return (
    specifier === publishedPackageName ||
    specifier.startsWith(`${publishedPackageName}/`) ||
    specifier.startsWith(`${publishedPackageName}-`)
  )
}

function isBare(specifier: string) {
  return !specifier.startsWith('.') && !path.isAbsolute(specifier)
}

function packageNameOf(specifier: string): string {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

export type DeclarationBundle = {
  /** Output file name (without `.d.ts`) → input declaration file. */
  input: Record<string, string>
  /** Published specifiers that this bundle provides (inlined, not external). */
  provides: string[]
  outDir: string
  /** Optional check of the emitted chunk's exports. */
  requiredExports?: Record<string, string[]>
}

function monorepoResolver(provides: Set<string>): Plugin {
  const publicIds = publicSpecifiers()
  const mappings = readPathMappings()
  return {
    name: 'backstage-declarations-resolver',
    resolveId(source) {
      if (!isOwnNamespace(source)) return null
      if (publicIds.has(source) && !provides.has(source)) {
        return {id: source, external: true}
      }
      const resolved = resolveMonorepoSpecifier(source, mappings)
      if (!resolved) {
        this.error(
          `Cannot resolve '${source}' to a declaration file. Is it in tsconfig.base.json paths, and was it built?`,
        )
      }
      return resolved
    },
    load(id) {
      // The emitted declarations carry `declarationMap` comments that would
      // otherwise end up in the bundle, pointing at maps that don't ship.
      if (!/\.d\.(m|c)?ts$/.test(id)) return null
      return fs
        .readFileSync(id, 'utf8')
        .replace(/^\/\/# sourceMappingURL=.*$/gm, '')
    },
  }
}

/**
 * Each entry is bundled on its own into a single self-contained file. (One
 * multi-input build would share chunks, but rollup renders the `types`
 * namespace in a shared chunk with getters, which rollup-plugin-dts can't
 * turn back into declarations.)
 */
export async function bundleDeclarations(bundle: DeclarationBundle) {
  const provides = new Set(bundle.provides)
  for (const [name, inputFile] of Object.entries(bundle.input)) {
    const fileName = `${name}.d.ts`
    const required = bundle.requiredExports?.[fileName] ?? []
    const build = await rollup({
      input: inputFile,
      external: (id) => {
        if (!isBare(id) || isOwnNamespace(id)) return false
        return !inlinePackages.has(packageNameOf(id))
      },
      plugins: [
        monorepoResolver(provides),
        dts({respectExternal: true}),
        {
          name: 'assert-bundled-dts-exports',
          generateBundle(_options, output) {
            const chunk = Object.values(output).find(
              (file): file is OutputChunk =>
                file.type === 'chunk' && file.fileName === fileName,
            )
            if (!chunk) {
              this.error(`Declarations bundler did not emit ${fileName}`)
            }
            for (const exportName of required) {
              if (!chunk.exports.includes(exportName)) {
                this.error(
                  `Bundled declarations ${fileName} are missing export '${exportName}'.`,
                )
              }
            }
          },
        },
      ],
      onwarn(warning, warn) {
        // Unresolved imports would ship as broken specifiers: fail instead.
        if (warning.code === 'UNRESOLVED_IMPORT') {
          throw new Error(`Declarations bundler: ${warning.message}`)
        }
        if (warning.code === 'CIRCULAR_DEPENDENCY') return
        warn(warning)
      },
    })
    await build.write({
      file: path.join(bundle.outDir, fileName),
      format: 'es',
    })
    await build.close()
  }
}
