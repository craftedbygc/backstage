/**
 * Runs Vite dependency pre-bundling (same path as `vite dev` startup).
 * Fails if published @unseenco/* packages have broken export maps, or if the
 * dev server plugin from `@unseenco/backstage/dev-server/vite` isn't mounted.
 */
import {createServer} from 'vite'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const packageRoot = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
)

const server = await createServer({
  root: packageRoot,
  configFile: path.join(packageRoot, 'vite.config.ts'),
  logLevel: 'error',
})

try {
  await server.listen({port: 4173, strictPort: true, host: '127.0.0.1'})
  const res = await fetch('http://127.0.0.1:4173/__backstage/health', {
    headers: {'x-backstage-dev': '1'},
  })
  const health = await res.json()
  if (
    health.name !== 'backstage-dev-server' ||
    !health.projects.includes('Compat')
  ) {
    throw new Error(`Unexpected dev server health: ${JSON.stringify(health)}`)
  }
} finally {
  await server.close()
}
