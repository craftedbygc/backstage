/**
 * Bundles the admin page's script (`client.ts`) into `client.generated.ts`,
 * so the runtime-neutral handler serves it as a plain string (Wrangler, Node
 * and Jest just import it). Node-only, dev-time: not part of any entry point.
 */
import * as fs from 'fs'
import * as path from 'path'
import {buildSync} from 'esbuild'

const dir = __dirname

/** The bundled, minified page script. */
export function bundleAdminClient(): string {
  const result = buildSync({
    entryPoints: [path.join(dir, 'client.ts')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    write: false,
    legalComments: 'none',
  })
  return result.outputFiles[0].text
}

export function writeAdminClient(): void {
  fs.writeFileSync(
    path.join(dir, 'client.generated.ts'),
    `// Generated from client.ts by devEnv/buildAdminUi.ts; don't edit.\n` +
      `export const ADMIN_CLIENT_JS = ${JSON.stringify(bundleAdminClient())}\n`,
  )
}
