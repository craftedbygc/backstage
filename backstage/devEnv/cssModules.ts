/**
 * Studio's CSS modules.
 *
 * A `.module.css` file under `backstage/studio/src` compiles to a JS module
 * that
 * - default-exports its class map (`styles.item` → `"Notifier_1a2b3c_item"`),
 *   using esbuild's own CSS modules (`local-css`), and
 * - registers its CSS with `studio/src/styles/styleRegistry.ts`, which adopts
 *   it into Studio's shadow root. Nothing is added to the host page's
 *   document.
 *
 * The same compiler backs the esbuild plugin (dist builds) and the Vite plugin
 * (playground). Jest maps `.css` to `identity-obj-proxy` instead.
 *
 * Use variants and states as `data-*` attribute selectors
 * (`.item[data-type='error']`), and always read class names from the import:
 * importing a module only for its side effect is tree-shaken away, because
 * the Studio package is `sideEffects: false`.
 */
import * as path from 'path'
import {promises as fs} from 'fs'
import {createHash} from 'crypto'
import * as esbuild from 'esbuild'
import type {Plugin as EsbuildPlugin} from 'esbuild'
import type {Plugin as VitePlugin} from 'vite'

export const CSS_MODULE_RE = /\.module\.css$/

const repoRoot = path.join(__dirname, '../..')
const studioSrc = path.join(__dirname, '../studio/src')

const toPosix = (p: string) => p.replace(/\\/g, '/')

/** Absolute path of the registry every compiled module imports. */
export const studioStyleRegistryPath = toPosix(
  path.join(studioSrc, 'styles/styleRegistry.ts'),
)

const VIRTUAL_NS = 'studio-css-module'
const VIRTUAL_ENTRY = 'studio-css-module-entry'

/**
 * A short, stable id for a CSS module: its name plus a hash of its path from
 * the repo root, e.g. `Notifier_1a2b3c`. esbuild prefixes local names with
 * it, which keeps two `Button.module.css` files from colliding.
 */
export function cssModuleId(file: string): string {
  const rel = toPosix(path.relative(repoRoot, file))
  const hash = createHash('sha1').update(rel).digest('hex').slice(0, 6)
  const name = path.basename(file).replace(CSS_MODULE_RE, '')
  return `${name.replace(/[^\w-]/g, '_')}_${hash}`
}

/** Compile one `.module.css` file to the JS module described above. */
export async function compileCssModule(
  file: string,
  opts: {minify?: boolean} = {},
): Promise<string> {
  const source = await fs.readFile(file, 'utf8')
  const id = cssModuleId(file)
  const dir = path.dirname(file)

  const result = await esbuild.build({
    stdin: {
      contents: `export {default} from '${VIRTUAL_ENTRY}'`,
      loader: 'js',
      resolveDir: dir,
    },
    bundle: true,
    write: false,
    outdir: dir,
    format: 'esm',
    // Not `minify`: minifying identifiers shortens local names to `a`, `b`…,
    // which would collide between modules compiled in separate builds.
    minifyWhitespace: opts.minify === true,
    minifySyntax: opts.minify === true,
    logLevel: 'silent',
    plugins: [
      {
        name: 'studio-css-module-source',
        setup(build) {
          build.onResolve({filter: new RegExp(`^${VIRTUAL_ENTRY}$`)}, () => ({
            // The base name becomes the prefix of every local name.
            path: `${id}.module.css`,
            namespace: VIRTUAL_NS,
          }))
          build.onLoad({filter: /.*/, namespace: VIRTUAL_NS}, () => ({
            contents: source,
            loader: 'local-css',
            resolveDir: dir,
          }))
        },
      },
    ],
  })

  const js = result.outputFiles.find((f) => f.path.endsWith('.js'))
  const css = result.outputFiles.find((f) => f.path.endsWith('.css'))
  if (!js) throw new Error(`studio-css-modules: no JS output for ${file}`)

  const cssText = (css?.text ?? '')
    // esbuild's banner comment names the virtual path; drop it.
    .replace(/^\/\* studio-css-module:[^*]*\*\/\n?/m, '')
    .trim()

  return [
    `import {registerStudioStyles} from ${JSON.stringify(
      studioStyleRegistryPath,
    )}`,
    js.text.trim(),
    `registerStudioStyles(${JSON.stringify(id)}, ${JSON.stringify(cssText)})`,
    '',
  ].join('\n')
}

/** For esbuild builds that bundle Studio's source. */
export function studioCssModulesEsbuildPlugin(): EsbuildPlugin {
  return {
    name: 'studio-css-modules',
    setup(build) {
      const minify = build.initialOptions.minify === true
      build.onLoad({filter: CSS_MODULE_RE}, async (args) => ({
        contents: await compileCssModule(args.path, {minify}),
        loader: 'js',
        resolveDir: path.dirname(args.path),
        watchFiles: [args.path],
      }))
    },
  }
}

/**
 * For the playground's Vite server and build. A Studio `.module.css` import is
 * resolved to `<file>.module.css.studio.js` so Vite's own CSS handling (which
 * would inject into the page's `<head>`) never sees it.
 */
export function studioCssModulesVitePlugin(): VitePlugin {
  const SUFFIX = '.studio.js'
  const studioSrcPosix = toPosix(studioSrc) + '/'
  const isStudioCssModule = (file: string) =>
    CSS_MODULE_RE.test(file) && toPosix(file).startsWith(studioSrcPosix)

  return {
    name: 'studio-css-modules',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (source.endsWith('.module.css' + SUFFIX)) return source
      // Vite's build adds queries such as `?used` to CSS imports.
      const [bare] = source.split('?')
      if (!importer || !CSS_MODULE_RE.test(bare)) return null
      const resolved = await this.resolve(bare, importer, {skipSelf: true})
      if (!resolved || !isStudioCssModule(resolved.id)) return null
      return toPosix(resolved.id) + SUFFIX
    },
    async load(id) {
      if (!id.endsWith('.module.css' + SUFFIX)) return null
      const file = id.slice(0, -SUFFIX.length).replace(/^\/@fs\//, '')
      this.addWatchFile(file)
      return compileCssModule(file)
    },
    handleHotUpdate({file, server, modules}) {
      if (!isStudioCssModule(file)) return
      const mod = server.moduleGraph.getModuleById(toPosix(file) + SUFFIX)
      if (!mod) return
      server.moduleGraph.invalidateModule(mod)
      return [...modules, mod]
    },
  }
}
