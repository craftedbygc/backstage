import type {Plugin} from 'vite'
import {
  createVersionsHandler,
  memoryStorage,
  sha256Hex,
  toNodeListener,
} from '../../server/src/node'

/** Path the demo versions server is mounted at on the playground's origin. */
export const PLAYGROUND_VERSIONS_PATH = '/__versions'

/**
 * Demo access key for the playground's versions server. Fine to commit: the
 * server only exists inside `yarn playground`, in memory.
 */
export const PLAYGROUND_SITE_KEY =
  'bs_site_playground_demokeydemokeydemokeydemokey0000'

/**
 * Mounts an in-memory Backstage versions server at `/__versions/v1`, with
 * account `demo`, site `playground` and {@link PLAYGROUND_SITE_KEY}. Every
 * demo uses it, each under its own project id. Versions are lost when the dev server restarts.
 */
export function playgroundVersionsServer(): Plugin {
  return {
    name: 'backstage-playground-versions-server',
    apply: 'serve',
    async configureServer(server) {
      const storage = memoryStorage()
      const at = new Date().toISOString()
      await storage.directory.createAccount({
        id: 'demo',
        name: 'Demo',
        createdAt: at,
      })
      await storage.directory.createSite({
        id: 'playground',
        accountId: 'demo',
        name: 'Playground',
        createdAt: at,
        updatedAt: at,
      })
      await storage.directory.createKey({
        id: 'playground',
        kind: 'site',
        accountId: 'demo',
        siteId: 'playground',
        name: 'Playground demo',
        hash: await sha256Hex(PLAYGROUND_SITE_KEY),
        createdAt: at,
      })
      const listener = toNodeListener(
        createVersionsHandler({storage, basePath: PLAYGROUND_VERSIONS_PATH}),
      )
      server.middlewares.use((req, res, next) => {
        const url = (req as {url?: string}).url ?? '/'
        if (
          url === PLAYGROUND_VERSIONS_PATH ||
          url.startsWith(PLAYGROUND_VERSIONS_PATH + '/')
        ) {
          // Vite's Connect types come from a newer @types/node than this repo's.
          listener(req as never, res as never)
        } else {
          next()
        }
      })
    },
  }
}
