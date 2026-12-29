import path from 'path'
import fs from 'fs'
import {gzipSync} from 'zlib'
import * as esbuild from 'esbuild'
import {definedGlobals} from './definedGlobals'
import {bundleTargets, getBundleConfig} from './bundleConfig'

function writeCoreLenisShim(pathToPackage: string) {
  const dist = path.join(pathToPackage, 'dist')
  fs.writeFileSync(
    path.join(dist, 'lenis.mjs'),
    `export { createLenisScrollDriver } from './lenis-entry.mjs';\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'lenis.js'),
    `'use strict';\nconst lenisEntry = require('./lenis-entry.js');\nexports.createLenisScrollDriver = lenisEntry.createLenisScrollDriver;\n`,
  )
  // `lenis-entry.d.ts` is emitted by the declarations bundler (build:ts).
  fs.writeFileSync(
    path.join(dist, 'lenis.d.ts'),
    `export { createLenisScrollDriver } from './lenis-entry';\nexport type { LenisScrollDriverSource } from './lenis-entry';\n`,
  )
}

function writeCorePrivateAPIsShim(pathToPackage: string) {
  const dist = path.join(pathToPackage, 'dist')
  fs.writeFileSync(
    path.join(dist, 'privateAPIs.mjs'),
    `export { privateAPI, setPrivateAPI, getBackstageCoreRafDriver, peekBackstageCoreRafDriver } from './index.mjs';\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'privateAPIs.js'),
    `'use strict';\nconst index = require('./index.js');\nexports.privateAPI = index.privateAPI;\nexports.setPrivateAPI = index.setPrivateAPI;\nexports.getBackstageCoreRafDriver = index.getBackstageCoreRafDriver;\nexports.peekBackstageCoreRafDriver = index.peekBackstageCoreRafDriver;\n`,
  )
  // `privateAPIs.d.ts` is emitted by the declarations bundler (build:ts):
  // these exports are `@internal`, so `index.d.ts` doesn't declare them.
}

/** Re-export shims so deep imports (e.g. from published `@unseenco/backstage/threejs`) resolve to the main bundle singleton. */
function writeStudioSubpathShims(
  dist: string,
  indexBasename: 'index' | 'index-lite',
) {
  fs.mkdirSync(path.join(dist, 'propEditors'), {recursive: true})

  const indexModule = `./${indexBasename}`

  fs.writeFileSync(
    path.join(dist, 'getStudio.mjs'),
    `export { getStudio as default, setStudio } from '${indexModule}.mjs';\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'getStudio.js'),
    `'use strict';\nconst index = require('${indexModule}.js');\nexports.default = index.getStudio;\nexports.setStudio = index.setStudio;\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'getStudio.d.ts'),
    `export { getStudio as default, setStudio } from '${indexModule}';\n`,
  )

  fs.writeFileSync(
    path.join(dist, 'propEditors/projectHasDivergedFromSavedState.mjs'),
    `export {
  projectHasDivergedFromSavedState,
  studioHasDivergedFromSavedState,
} from '../${indexBasename}.mjs';\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'propEditors/projectHasDivergedFromSavedState.js'),
    `'use strict';\nconst index = require('../${indexBasename}.js');\nexports.projectHasDivergedFromSavedState = index.projectHasDivergedFromSavedState;\nexports.studioHasDivergedFromSavedState = index.studioHasDivergedFromSavedState;\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'propEditors/projectHasDivergedFromSavedState.d.ts'),
    `export {
  projectHasDivergedFromSavedState,
  studioHasDivergedFromSavedState,
} from '../${indexBasename}';\n`,
  )

  fs.writeFileSync(
    path.join(dist, 'propEditors/objectHasDivergedFromSavedState.mjs'),
    `export {
  objectHasDivergedFromSavedState,
  sheetObjectDivergesFromSavedState,
} from '../${indexBasename}.mjs';\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'propEditors/objectHasDivergedFromSavedState.js'),
    `'use strict';\nconst index = require('../${indexBasename}.js');\nexports.objectHasDivergedFromSavedState = index.objectHasDivergedFromSavedState;\nexports.sheetObjectDivergesFromSavedState = index.sheetObjectDivergesFromSavedState;\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'propEditors/objectHasDivergedFromSavedState.d.ts'),
    `export {
  objectHasDivergedFromSavedState,
  sheetObjectDivergesFromSavedState,
} from '../${indexBasename}';\n`,
  )
}

/** Lite bundles are emitted as `index-lite.*` then published as `index.*`; fix map URLs. */
function copyRenamedLiteIndexArtifact(from: string, to: string) {
  const base = path.basename(to)
  if (base.endsWith('.map')) {
    const map = JSON.parse(fs.readFileSync(from, 'utf8')) as {file?: string}
    if (map.file?.startsWith('index-lite.')) {
      map.file = map.file.replace(/^index-lite\./, 'index.')
    }
    fs.writeFileSync(to, JSON.stringify(map))
    return
  }

  const text = fs.readFileSync(from, 'utf8')
  const rewritten = text.replace(
    /\/\/# sourceMappingURL=index-lite\.(mjs|js)\.map/g,
    '//# sourceMappingURL=index.$1.map',
  )
  fs.writeFileSync(to, rewritten)
}

function copyCoreLitePackageArtifacts(coreDist: string, coreLiteDist: string) {
  fs.mkdirSync(coreLiteDist, {recursive: true})
  const liteArtifacts = [
    'index-lite.js',
    'index-lite.mjs',
    'index-lite.js.map',
    'index-lite.mjs.map',
  ]
  for (const file of liteArtifacts) {
    const from = path.join(coreDist, file)
    if (fs.existsSync(from)) {
      const toName = file.replace('index-lite', 'index')
      copyRenamedLiteIndexArtifact(from, path.join(coreLiteDist, toName))
    }
  }
  // `index.d.ts` is emitted by the declarations bundler (build:ts).

  const privateApis = ['privateAPIs.js', 'privateAPIs.mjs']
  for (const file of privateApis) {
    const from = path.join(coreDist, file)
    if (fs.existsSync(from)) {
      fs.copyFileSync(from, path.join(coreLiteDist, file))
    }
  }
}

function copyStudioLitePackageArtifacts(
  studioDist: string,
  studioLiteDist: string,
) {
  fs.mkdirSync(studioLiteDist, {recursive: true})
  const liteArtifacts = [
    'index-lite.js',
    'index-lite.mjs',
    'index-lite.js.map',
    'index-lite.mjs.map',
  ]
  for (const file of liteArtifacts) {
    const from = path.join(studioDist, file)
    if (fs.existsSync(from)) {
      const toName = file.replace('index-lite', 'index')
      copyRenamedLiteIndexArtifact(from, path.join(studioLiteDist, toName))
    }
  }
  // `index.d.ts` is emitted by the declarations bundler (build:ts).

  for (const sub of ['getStudio', 'propEditors']) {
    const subSrc = path.join(studioDist, sub)
    const subDst = path.join(studioLiteDist, sub)
    if (!fs.existsSync(subSrc)) continue
    fs.mkdirSync(subDst, {recursive: true})
    for (const entry of fs.readdirSync(subSrc)) {
      fs.copyFileSync(path.join(subSrc, entry), path.join(subDst, entry))
    }
  }
}

function formatKiB(bytes: number): string {
  return (bytes / 1024).toFixed(1)
}

/**
 * Compare bundle sizes (run after `yarn workspace backstage build:js`).
 * Set `BACKSTAGE_LITE_LOG_BUNDLE_SIZES=1` to print sizes when building.
 *
 * Core artifacts are built **unminified**; studio artifacts are **minified**.
 * Also prints both, and the gzipped size, for each via one-off esbuild passes.
 */
async function logBackstageLiteBundleSizesIfRequested() {
  if (process.env.BACKSTAGE_LITE_LOG_BUNDLE_SIZES !== '1') return

  const pairs = [
    ['core', 'index'],
    ['core', 'index-lite'],
    ['core-lite', 'index'],
    ['studio', 'index'],
    ['studio', 'index-lite'],
  ] as const

  for (const [pkg, base] of pairs) {
    const dist = path.join(__dirname, '../', pkg, 'dist')
    for (const ext of ['js', 'mjs'] as const) {
      const file = path.join(dist, `${base}.${ext}`)
      if (fs.existsSync(file)) {
        const kb = formatKiB(fs.statSync(file).size)
        console.log(`[backstage-lite sizes] ${pkg}/${base}.${ext}: ${kb} KiB`)
      }
    }
  }

  console.log(
    '[backstage-lite sizes] --- unminified / minified / minified + gzipped (index.mjs) ---',
  )

  await Promise.all(
    bundleTargets.map(async (target) => {
      const [unminified, minified] = await Promise.all(
        [false, true].map(async (minify) => {
          const {outputFiles} = await esbuild.build({
            ...getBundleConfig(target),
            sourcemap: false,
            format: 'esm',
            outfile: 'index.mjs',
            write: false,
            minify,
          })
          return outputFiles.find((f) => f.path.endsWith('.mjs'))!.contents
        }),
      )
      console.log(
        `[backstage-lite sizes] ${target.which}${
          target.backstageLite ? '-lite' : ''
        }: ${formatKiB(unminified.byteLength)} KiB / ${formatKiB(
          minified.byteLength,
        )} KiB / ${formatKiB(gzipSync(minified).byteLength)} KiB`,
      )
    }),
  )
}

export async function createBundles(watch: boolean) {
  for (const target of bundleTargets) {
    const pathToPackage = path.join(__dirname, '../', target.which)
    const esbuildConfig = getBundleConfig(target)

    const outputs: Array<{outfile: string; format: 'cjs' | 'esm'}> = [
      {
        outfile: path.join(pathToPackage, `dist/${target.outBasename}.js`),
        format: 'cjs',
      },
      {
        outfile: path.join(pathToPackage, `dist/${target.outBasename}.mjs`),
        format: 'esm',
      },
    ]

    for (const {outfile, format} of outputs) {
      const ctx = await esbuild.context({
        ...esbuildConfig,
        outfile,
        format,
      })

      if (watch) {
        await ctx.watch()
      } else {
        await ctx.rebuild()
        await ctx.dispose()
      }
    }
  }

  if (!watch) {
    const corePackage = path.join(__dirname, '../core')
    const coreDist = path.join(corePackage, 'dist')
    writeCorePrivateAPIsShim(corePackage)
    writeCoreLenisShim(corePackage)

    const coreLiteDist = path.join(__dirname, '../core-lite/dist')
    copyCoreLitePackageArtifacts(coreDist, coreLiteDist)
    writeCorePrivateAPIsShim(path.join(__dirname, '../core-lite'))

    const studioPackage = path.join(__dirname, '../studio')
    const studioDist = path.join(studioPackage, 'dist')
    writeStudioSubpathShims(studioDist, 'index')

    const studioLiteDist = path.join(__dirname, '../studio-lite/dist')
    copyStudioLitePackageArtifacts(studioDist, studioLiteDist)
    writeStudioSubpathShims(studioLiteDist, 'index')

    // Small entry points of their own, outside the core bundle.
    const smallEntries: Parameters<typeof esbuild.build>[0] = {
      entryPoints: {
        controls: path.join(corePackage, 'src/controls.ts'),
        'controls-elements': path.join(
          corePackage,
          'src/controlsElements/index.ts',
        ),
        'lenis-entry': path.join(corePackage, 'src/lenis.ts'),
        'studio-requested': path.join(corePackage, 'src/studio-requested.ts'),
      },
      outdir: coreDist,
      target: 'es2020',
      loader: {'.png': 'file', '.svg': 'dataurl'},
      bundle: true,
      sourcemap: true,
      supported: {
        'template-literal': false,
      },
      define: {
        ...definedGlobals,
        __BACKSTAGE_LITE__: 'false',
      },
      external: ['@unseenco/backstage/dataverse'],
      platform: 'neutral',
      mainFields: ['browser', 'module', 'main'],
      conditions: ['browser', 'node'],
    }
    await esbuild.build({...smallEntries, format: 'cjs'})
    await esbuild.build({
      ...smallEntries,
      format: 'esm',
      outExtension: {'.js': '.mjs'},
    })

    try {
      await logBackstageLiteBundleSizesIfRequested()
    } catch (err) {
      console.warn('[backstage-lite sizes] extended metrics failed:', err)
    }
  }
}
