import path from 'path'
import type * as esbuild from 'esbuild'
import {definedGlobals} from './definedGlobals'
import {foldLiteChecksEsbuildPlugin} from './foldLiteChecks'
import {studioCssModulesEsbuildPlugin} from './cssModules'

export type BundleTarget = {
  which: 'core' | 'studio'
  entry: string
  outBasename: 'index' | 'index-lite'
  backstageLite: boolean
}

export const bundleTargets: BundleTarget[] = [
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

/** The esbuild config of a core or Studio bundle, without its output. */
export function getBundleConfig(target: BundleTarget) {
  const pathToPackage = path.join(__dirname, '../', target.which)
  const config = {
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
    } as Record<string, string>,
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
    plugins: target.backstageLite ? [foldLiteChecksEsbuildPlugin()] : [],
  } satisfies esbuild.BuildOptions as esbuild.BuildOptions

  if (target.which === 'core') {
    config.platform = 'neutral'
    config.mainFields = ['browser', 'module', 'main']
    config.conditions = ['browser', 'node']
  } else {
    config.define!['process.env.NODE_ENV'] = JSON.stringify('production')
    config.minify = true

    // `.module.css` → class map + a sheet adopted into Studio's shadow root.
    config.plugins!.push(studioCssModulesEsbuildPlugin())
  }

  return config
}
