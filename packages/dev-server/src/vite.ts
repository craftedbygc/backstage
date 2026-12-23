/**
 * Vite plugin that mounts the Backstage dev server on Vite's own dev server,
 * so Studio can save project state files with nothing extra to run.
 *
 * @packageDocumentation
 */
import path from 'path'
import type {DevStateHandlerOptions} from './handler'
import {createDevStateHandler} from './handler'
import {toNodeMiddleware} from './node'
import type {NodeMiddleware} from './node'
import {announceClaudeSetup} from './claudeSetup'
import {DEV_SERVER_BASE_PATH} from './protocol'

/** The parts of Vite's dev server this plugin uses (keeps `vite` out of our types). */
export interface ViteDevServerLike {
  middlewares: {use(fn: NodeMiddleware): unknown}
  config: {root: string; server?: {https?: unknown}}
  /** Used to set up Claude Code once Vite listens. */
  httpServer?: {
    once(event: 'listening' | 'close', fn: () => void): unknown
    address(): {port: number} | string | null
  } | null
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
      const handler = createDevStateHandler({
        cwd: server.config.root,
        ...options,
        onWrite(file, projectId) {
          recentWrites.set(normalise(file), Date.now())
          options.onWrite?.(file, projectId)
        },
      })
      server.middlewares.use(
        toNodeMiddleware(handler, {
          basePath: options.basePath,
          maxBodyBytes: options.maxBodyBytes,
        }),
      )
      const mcp = handler.mcp
      const httpServer = server.httpServer
      if (mcp && httpServer) {
        let announcement: {cancel(): void} | undefined
        httpServer.once('listening', () => {
          const address = httpServer.address()
          if (!address || typeof address === 'string') return
          const base = (options.basePath ?? DEV_SERVER_BASE_PATH).replace(
            /\/$/,
            '',
          )
          const protocol = server.config.server?.https ? 'https' : 'http'
          const url = `${protocol}://localhost:${address.port}${base}/mcp`
          // After Vite's own banner.
          const timer = setTimeout(() => {
            announcement = announceClaudeSetup({
              mcp,
              url,
              dir: options.cwd ?? server.config.root,
            })
          }, 300)
          announcement = {cancel: () => clearTimeout(timer)}
        })
        httpServer.once('close', () => {
          announcement?.cancel()
          mcp.close()
        })
      }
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
export type {DevStateHandlerOptions, DevServerMcpOptions} from './handler'
export type {DevServerConfig} from './config'
export type {RelayTimings} from './relay'
export type {LaunchEditor, EditorLaunch} from './openInEditor'
export type {NodeMiddleware} from './node'
