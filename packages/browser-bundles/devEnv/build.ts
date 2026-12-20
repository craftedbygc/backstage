import * as path from 'path'
import {build} from 'esbuild'
import type {BuildOptions} from 'esbuild'
import {studioCssModulesEsbuildPlugin} from '../../../backstage/devEnv/cssModules'

const definedGlobals = {
  global: 'window',
  'process.env.BACKSTAGE_VERSION': JSON.stringify(
    require('../package.json').version,
  ),
}

async function createBundles() {
  const pathToPackage = path.join(__dirname, '../')
  const esbuildConfig: BuildOptions = {
    bundle: true,
    sourcemap: true,
    define: definedGlobals,
    platform: 'browser',
    loader: {
      '.png': 'dataurl',
      '.glb': 'dataurl',
      '.gltf': 'dataurl',
      '.svg': 'dataurl',
      '.woff2': 'dataurl',
    },
    mainFields: ['browser', 'module', 'main'],
    target: 'es2020',
    conditions: ['browser', 'node'],
    plugins: [studioCssModulesEsbuildPlugin()],
  }

  await Promise.all([
    build({
      ...esbuildConfig,
      entryPoints: [path.join(pathToPackage, 'src/core-and-studio.ts')],
      outfile: path.join(pathToPackage, 'dist/core-and-studio.js'),
      format: 'iife',
    }),
    build({
      ...esbuildConfig,
      entryPoints: [path.join(pathToPackage, 'src/core-only.ts')],
      outfile: path.join(pathToPackage, 'dist/core-only.min.js'),
      minify: true,
      format: 'iife',
      define: {
        ...definedGlobals,
        'process.env.NODE_ENV': JSON.stringify('production'),
      },
    }),
  ])
}

void createBundles()
