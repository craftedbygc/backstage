import type {Plugin} from 'vite'
import {
  CSS_MODULE_RE,
  compileCssModule,
  studioSrc,
  toPosix,
} from '../../../backstage/devEnv/cssModules'

/**
 * For the playground's Vite server and build. A Studio `.module.css` import is
 * resolved to `<file>.module.css.studio.js` so Vite's own CSS handling (which
 * would inject into the page's `<head>`) never sees it.
 */
export function studioCssModulesVitePlugin(): Plugin {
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
