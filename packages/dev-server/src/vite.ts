/**
 * Vite plugin that mounts the Backstage dev server on Vite's own dev server,
 * so Studio can save project state files with nothing extra to run.
 *
 * @packageDocumentation
 */
import path from 'path'
import type {DevStateHandlerOptions} from './handler'
import {createDevStateMiddleware} from './node'
import type {NodeMiddleware} from './node'

/** The parts of Vite's dev server this plugin uses (keeps `vite` out of our types). */
export interface ViteDevServerLike {
  middlewares: {use(fn: NodeMiddleware): unknown}
  config: {root: string}
}

/** Structurally compatible with Vite's `Plugin` (Vite 4 and later). */
export interface BackstageDevServerVitePlugin {
  name: string
  apply: 'serve'
  configureServer(server: ViteDevServerLike): void
  handleHotUpdate(ctx: {file: string}): never[] | void
}

const normalise = (file: string) => {
  const resolved = path.resolve(file)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

/**
 * Mounts the Backstage dev server on Vite's dev server at `/__backstage`, so
 * Studio can save state files without a separate `backstage dev` process.
 * Only active in `vite dev`; never part of a build.
 *
 * Works for anything built on Vite: Nuxt, SvelteKit, Astro, Remix (Vite), etc.
 *
 * @example
 * ```ts
 * // vite.config.ts
 * import {backstageDevServer} from '@unseenco/backstage/dev-server/vite'
 * export default {plugins: [backstageDevServer()]}
 * ```
 */
export function backstageDevServer(
  options: DevStateHandlerOptions = {},
): BackstageDevServerVitePlugin {
  // Files we just wrote: their change event shouldn't reload the page, since
  // Studio already has that state.
  const recentWrites = new Map<string, number>()

  return {
    name: 'backstage-dev-server',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(
        createDevStateMiddleware({
          cwd: server.config.root,
          ...options,
          onWrite(file, projectId) {
            recentWrites.set(normalise(file), Date.now())
            options.onWrite?.(file, projectId)
          },
        }),
      )
    },
    handleHotUpdate(ctx) {
      const key = normalise(ctx.file)
      const writtenAt = recentWrites.get(key)
      if (writtenAt !== undefined && Date.now() - writtenAt < 5000) {
        recentWrites.delete(key)
        return []
      }
    },
  }
}

export default backstageDevServer

// Types the plugin's options refer to, so its docs page can link them.
export type {DevStateHandlerOptions} from './handler'
export type {DevServerConfig} from './config'
export type {LaunchEditor, EditorLaunch} from './openInEditor'
export type {NodeMiddleware} from './node'
