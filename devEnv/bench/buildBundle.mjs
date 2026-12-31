/**
 * Bundles core and dataverse of a checkout the way an app's production build
 * does. `root` can be another checkout, to compare two versions. `published`
 * bundles what `yarn cli build` made there instead of the source, which is what
 * visitors get: the package is compiled with other settings.
 */
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const here = path.dirname(fileURLToPath(import.meta.url))
export const defaultRoot = path.join(here, '../..')

export async function buildBundle({
  root = defaultRoot,
  outfile,
  minify = false,
  lite = false,
  published = false,
  metafile = false,
  format = 'cjs',
}) {
  const index = lite ? 'index-lite' : 'index'
  const [core, dataverse] = published
    ? [
        `packages/backstage/dist/core/${index}.mjs`,
        'packages/backstage/dist/dataverse/index.mjs',
      ]
    : [`backstage/core/src/${index}.ts`, 'packages/dataverse/src/index.ts']
  const contents = `
    export * from ${JSON.stringify(path.join(root, core))}
    export * as dataverse from ${JSON.stringify(path.join(root, dataverse))}
  `
  return build({
    stdin: {contents, resolveDir: root, loader: 'ts'},
    outfile,
    bundle: true,
    minify,
    metafile,
    format,
    keepNames: false,
    target: 'es2020',
    platform: 'neutral',
    mainFields: ['browser', 'module', 'main'],
    conditions: ['browser', 'node'],
    // Its aliases lead to the source
    ...(published
      ? {tsconfigRaw: '{}'}
      : {tsconfig: path.join(root, 'tsconfig.base.json')}),
    loader: {'.png': 'file', '.svg': 'dataurl'},
    define: {
      __BACKSTAGE_LITE__: lite ? 'true' : 'false',
      'process.env.NODE_ENV': '"production"',
      'process.env.BACKSTAGE_VERSION': '"bench"',
      'global.Set': 'Set',
    },
    logLevel: 'error',
  })
}
