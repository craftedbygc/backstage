/**
 * Bundles the published declarations of core, core-lite, studio and
 * studio-lite into their `dist` folders. Runs after `tsc --build` has emitted
 * `.temp/declarations` (see `build:ts` in `backstage/package.json`).
 */
import path from 'path'
import {bundleDeclarations} from './bundleDeclarations'

const backstageRoot = path.join(__dirname, '../..')
const declarations = (s: string) =>
  path.join(backstageRoot, '.temp/declarations', s)
const dist = (pkg: string) => path.join(backstageRoot, pkg, 'dist')

const coreRequiredExports = [
  'types',
  'getProject',
  'createRafDriver',
  'setCoreRafDriver',
  'IRafDriver',
]

async function main() {
  await Promise.all([
    bundleDeclarations({
      input: {
        index: declarations('core/src/index.d.ts'),
        controls: declarations('core/src/controls.d.ts'),
        'controls-elements': declarations(
          'core/src/controlsElements/index.d.ts',
        ),
        'lenis-entry': declarations('core/src/lenis.d.ts'),
        privateAPIs: declarations('core/src/privateAPIs.d.ts'),
        'studio-requested': declarations('core/src/studio-requested.d.ts'),
      },
      provides: [
        '@unseenco/backstage',
        '@unseenco/backstage/controls',
        '@unseenco/backstage/controls/elements',
        '@unseenco/backstage/lenis',
        '@unseenco/backstage/privateAPIs',
        '@unseenco/backstage/studio-requested',
      ],
      outDir: dist('core'),
      requiredExports: {'index.d.ts': coreRequiredExports},
    }),
    bundleDeclarations({
      input: {
        index: declarations('core/src/index-lite.d.ts'),
        privateAPIs: declarations('core/src/privateAPIs.d.ts'),
      },
      provides: [
        '@unseenco/backstage/core-lite',
        '@unseenco/backstage/core-lite/privateAPIs',
      ],
      outDir: dist('core-lite'),
      requiredExports: {'index.d.ts': coreRequiredExports},
    }),
    bundleDeclarations({
      input: {index: declarations('studio/src/index.d.ts')},
      provides: ['@unseenco/backstage/studio'],
      outDir: dist('studio'),
    }),
    bundleDeclarations({
      input: {index: declarations('studio/src/index-lite.d.ts')},
      provides: ['@unseenco/backstage/studio-lite'],
      outDir: dist('studio-lite'),
    }),
  ])
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
