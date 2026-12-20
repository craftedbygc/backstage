import path from 'path'
import fs from 'fs'
import * as esbuild from 'esbuild'
import {definedGlobals} from './definedGlobals'
import {createStudioLiteEsbuildStubsPlugin} from './studioLiteEsbuildStubs'
import {studioCssModulesEsbuildPlugin} from './cssModules'

function writeCoreLenisShim(pathToPackage: string) {
  const dist = path.join(pathToPackage, 'dist')
  fs.writeFileSync(
    path.join(dist, 'lenis.mjs'),
    `export { createLenisScrollDriver } from './lenis-entry.mjs';\nexport type { LenisScrollDriverSource } from './lenis-entry.mjs';\n`,
  )
  fs.writeFileSync(
    path.join(dist, 'lenis.js'),
    `'use strict';\nconst lenisEntry = require('./lenis-entry.js');\nexports.createLenisScrollDriver = lenisEntry.createLenisScrollDriver;\n`,
  )
  const lenisDts = path.join(
    __dirname,
    '../.temp/declarations/core/src/lenis.d.ts',
  )
  if (fs.existsSync(lenisDts)) {
    fs.copyFileSync(lenisDts, path.join(dist, 'lenis-entry.d.ts'))
  }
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
  fs.writeFileSync(
    path.join(dist, 'privateAPIs.d.ts'),
    `export { privateAPI, setPrivateAPI, getBackstageCoreRafDriver, peekBackstageCoreRafDriver } from './index';\n`,
  )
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
  const indexDts = path.join(coreDist, 'index-lite.d.ts')
  if (fs.existsSync(indexDts)) {
    fs.copyFileSync(indexDts, path.join(coreLiteDist, 'index.d.ts'))
  } else if (fs.existsSync(path.join(coreDist, 'index.d.ts'))) {
    fs.copyFileSync(
      path.join(coreDist, 'index.d.ts'),
      path.join(coreLiteDist, 'index.d.ts'),
    )
  }

  const privateApis = ['privateAPIs.js', 'privateAPIs.mjs', 'privateAPIs.d.ts']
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
  const indexDts = path.join(studioDist, 'index-lite.d.ts')
  if (fs.existsSync(indexDts)) {
    fs.copyFileSync(indexDts, path.join(studioLiteDist, 'index.d.ts'))
  } else if (fs.existsSync(path.join(studioDist, 'index.d.ts'))) {
    fs.copyFileSync(
      path.join(studioDist, 'index.d.ts'),
      path.join(studioLiteDist, 'index.d.ts'),
    )
  }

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
 * Also prints minified (core) / unminified (studio) via one-off esbuild passes.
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

  const metrics: Array<{
    label: string
    entry: string
    backstageLite: boolean
    which: 'core' | 'studio'
  }> = [
    {
      label: 'core',
      entry: 'index.ts',
      backstageLite: false,
      which: 'core',
    },
    {
      label: 'core-lite',
      entry: 'index-lite.ts',
      backstageLite: true,
      which: 'core',
    },
    {
      label: 'studio',
      entry: 'index.ts',
      backstageLite: false,
      which: 'studio',
    },
    {
      label: 'studio-lite',
      entry: 'index-lite.ts',
      backstageLite: true,
      which: 'studio',
    },
  ]

  console.log(
    '[backstage-lite sizes] --- unminified / minified (index.js, esbuild) ---',
  )

  for (const {label, entry, backstageLite, which} of metrics) {
    const pathToPackage = path.join(__dirname, '../', which)
    const builtFile = path.join(
      pathToPackage,
      'dist',
      entry === 'index-lite.ts' ? 'index-lite.js' : 'index.js',
    )

    const sharedConfig: Parameters<typeof esbuild.build>[0] = {
      entryPoints: [path.join(pathToPackage, 'src', entry)],
      target: 'es2020',
      loader: {'.png': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl'},
      bundle: true,
      write: false,
      supported: {'template-literal': false},
      define: {
        ...definedGlobals,
        __BACKSTAGE_LITE__: backstageLite ? 'true' : 'false',
        __IS_VISUAL_REGRESSION_TESTING: 'false',
        ...(which === 'studio'
          ? {'process.env.NODE_ENV': JSON.stringify('production')}
          : {}),
      },
      external: ['@unseenco/backstage/dataverse'],
      format: 'cjs',
    }

    if (which === 'core') {
      sharedConfig.platform = 'neutral'
      sharedConfig.mainFields = ['browser', 'module', 'main']
      sharedConfig.conditions = ['browser', 'node']
      if (backstageLite) {
        const coreSrc = path.join(pathToPackage, 'src')
        sharedConfig.plugins = [
          {
            name: 'backstage-core-lite-stubs',
            setup(build) {
              build.onResolve({filter: /sheetGetSequenceFull$/}, () => ({
                path: path.join(
                  coreSrc,
                  'sheets/sheetGetSequenceFull.liteStub.ts',
                ),
              }))
              build.onResolve({filter: /sheetPageScrollAndGsapFull$/}, () => ({
                path: path.join(
                  coreSrc,
                  'sheets/sheetPageScrollAndGsapFull.liteStub.ts',
                ),
              }))
              build.onResolve({filter: /sheetObjectSequencedFull$/}, () => ({
                path: path.join(
                  coreSrc,
                  'sheetObjects/sheetObjectSequencedFull.liteStub.ts',
                ),
              }))
            },
          },
        ]
      }
    } else {
      sharedConfig.plugins = [
        ...(backstageLite
          ? [
              createStudioLiteEsbuildStubsPlugin(
                path.join(pathToPackage, 'src'),
              ),
            ]
          : []),
        studioCssModulesEsbuildPlugin(),
      ]
    }

    const unminResult = await esbuild.build({
      ...sharedConfig,
      minify: false,
    })
    const minResult = await esbuild.build({
      ...sharedConfig,
      minify: true,
    })
    const unminBytes = unminResult.outputFiles?.[0]?.contents.byteLength ?? 0
    const minBytes = minResult.outputFiles?.[0]?.contents.byteLength ?? 0
    const builtBytes = fs.existsSync(builtFile)
      ? fs.statSync(builtFile).size
      : 0

    console.log(
      `[backstage-lite sizes] ${label}: unminified ${formatKiB(
        unminBytes,
      )} KiB, minified ${formatKiB(minBytes)} KiB (on-disk dist ${formatKiB(
        builtBytes,
      )} KiB)`,
    )
  }
}

type BundleTarget = {
  which: 'core' | 'studio'
  entry: string
  outBasename: string
  backstageLite: boolean
}

export async function createBundles(watch: boolean) {
  const targets: BundleTarget[] = [
    {
      which: 'core',
      entry: 'index.ts',
      outBasename: 'index',
      backstageLite: false,
    },
    {
      which: 'core',
      entry: 'index-lite.ts',
      outBasename: 'index-lite',
      backstageLite: true,
    },
    {
      which: 'studio',
      entry: 'index.ts',
      outBasename: 'index',
      backstageLite: false,
    },
    {
      which: 'studio',
      entry: 'index-lite.ts',
      outBasename: 'index-lite',
      backstageLite: true,
    },
  ]

  for (const target of targets) {
    const pathToPackage = path.join(__dirname, '../', target.which)
    const esbuildConfig: Parameters<typeof esbuild.context>[0] = {
      entryPoints: [path.join(pathToPackage, 'src', target.entry)],
      target: 'es2020',
      loader: {'.png': 'file', '.svg': 'dataurl', '.woff2': 'dataurl'},
      bundle: true,
      sourcemap: true,
      supported: {
        // 'unicode-escapes': false,
        'template-literal': false,
      },
      define: {
        ...definedGlobals,
        __BACKSTAGE_LITE__: target.backstageLite ? 'true' : 'false',
        __IS_VISUAL_REGRESSION_TESTING: 'false',
      },
      external: [
        '@unseenco/backstage/dataverse',
        /**
         * Prevents double-bundling react.
         *
         * @remarks
         * Ideally we'd want to just bundle our own fixed version of react to keep things
         * simple, but for now we keep react external because we're exposing these
         * react-dependant API from \@unseenco/backstage/studio:
         *
         * - `ToolbarIconButton`
         * - `IStudio['extend']({globalToolbar: {component}})`
         *
         * It's probably possible to bundle our own react version and somehow share it
         * with the plugins, but that's not urgent atm.
         */
        // 'react',
        // 'react-dom',
      ],
    }

    if (target.which === 'core') {
      esbuildConfig.platform = 'neutral'
      esbuildConfig.mainFields = ['browser', 'module', 'main']
      esbuildConfig.conditions = ['browser', 'node']

      if (target.backstageLite) {
        const coreSrc = path.join(pathToPackage, 'src')
        esbuildConfig.plugins = [
          {
            name: 'backstage-core-lite-stubs',
            setup(build) {
              build.onResolve({filter: /sheetGetSequenceFull$/}, () => ({
                path: path.join(
                  coreSrc,
                  'sheets/sheetGetSequenceFull.liteStub.ts',
                ),
              }))
              build.onResolve({filter: /sheetPageScrollAndGsapFull$/}, () => ({
                path: path.join(
                  coreSrc,
                  'sheets/sheetPageScrollAndGsapFull.liteStub.ts',
                ),
              }))
              build.onResolve({filter: /sheetObjectSequencedFull$/}, () => ({
                path: path.join(
                  coreSrc,
                  'sheetObjects/sheetObjectSequencedFull.liteStub.ts',
                ),
              }))
            },
          },
        ]
      }
    } else {
      esbuildConfig.define!['process.env.NODE_ENV'] =
        JSON.stringify('production')

      esbuildConfig.minify = true

      const studioSrc = path.join(pathToPackage, 'src')
      esbuildConfig.plugins = [
        ...(target.backstageLite
          ? [createStudioLiteEsbuildStubsPlugin(studioSrc)]
          : []),
        // `.module.css` → class map + a sheet adopted into Studio's shadow root.
        studioCssModulesEsbuildPlugin(),
      ]
    }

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

    const coreIndexDts = path.join(coreDist, 'index.d.ts')
    const coreIndexLiteDts = path.join(coreDist, 'index-lite.d.ts')
    if (fs.existsSync(coreIndexDts) && !fs.existsSync(coreIndexLiteDts)) {
      fs.copyFileSync(coreIndexDts, coreIndexLiteDts)
    }

    const coreLiteDist = path.join(__dirname, '../core-lite/dist')
    copyCoreLitePackageArtifacts(coreDist, coreLiteDist)
    writeCorePrivateAPIsShim(path.join(__dirname, '../core-lite'))

    const studioPackage = path.join(__dirname, '../studio')
    const studioDist = path.join(studioPackage, 'dist')
    writeStudioSubpathShims(studioDist, 'index')

    const studioLiteDist = path.join(__dirname, '../studio-lite/dist')
    copyStudioLitePackageArtifacts(studioDist, studioLiteDist)
    writeStudioSubpathShims(studioLiteDist, 'index')

    const indexDts = path.join(studioDist, 'index.d.ts')
    const indexLiteDts = path.join(studioDist, 'index-lite.d.ts')
    if (fs.existsSync(indexDts) && !fs.existsSync(indexLiteDts)) {
      fs.copyFileSync(indexDts, indexLiteDts)
    }

    const lenisOutputs: Array<{outfile: string; format: 'cjs' | 'esm'}> = [
      {
        outfile: path.join(corePackage, 'dist/lenis-entry.js'),
        format: 'cjs',
      },
      {
        outfile: path.join(corePackage, 'dist/lenis-entry.mjs'),
        format: 'esm',
      },
    ]
    const lenisConfig: Parameters<typeof esbuild.context>[0] = {
      entryPoints: [path.join(corePackage, 'src/lenis.ts')],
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
        __IS_VISUAL_REGRESSION_TESTING: 'false',
      },
      external: ['@unseenco/backstage/dataverse'],
      platform: 'neutral',
      mainFields: ['browser', 'module', 'main'],
      conditions: ['browser', 'node'],
    }
    for (const {outfile, format} of lenisOutputs) {
      const ctx = await esbuild.context({
        ...lenisConfig,
        outfile,
        format,
      })
      await ctx.rebuild()
      await ctx.dispose()
    }

    try {
      await logBackstageLiteBundleSizesIfRequested()
    } catch (err) {
      console.warn('[backstage-lite sizes] extended metrics failed:', err)
    }
  }
}
