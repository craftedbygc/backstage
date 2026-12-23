import fs from 'fs'
import path from 'path'
import type * as esbuild from 'esbuild'

const SRC_DIRS = ['core', 'studio'].map((pkg) =>
  path.join(__dirname, '..', pkg, 'src'),
)

const LITE_CHECK_CALL =
  /(?<!function )\b(?:isBackstageLiteMode|isBackstageLiteStudio|isBackstageLiteStudioLocked)\(\)/g

/**
 * Turns every `isBackstageLiteMode()` and `isBackstageLiteStudio()` call into
 * `true`, so that esbuild drops the code Lite never runs along with its
 * imports. esbuild can't work that out itself, as it doesn't inline functions
 * across modules.
 *
 * It only drops the branch of an `if`, `?:`, `&&` or `||`. The imports used
 * after an `if (isBackstageLiteMode()) return` stay in the bundle, so put
 * sequencing code inside the condition instead.
 */
export function foldLiteChecks(source: string): string {
  // Same length, so that source maps still point at the right columns.
  return source.replace(LITE_CHECK_CALL, (call) => 'true'.padEnd(call.length))
}

export function foldLiteChecksEsbuildPlugin(): esbuild.Plugin {
  return {
    name: 'backstage-fold-lite-checks',
    setup(build) {
      build.onLoad({filter: /\.tsx?$/}, async (args) => {
        if (!SRC_DIRS.some((dir) => args.path.startsWith(dir + path.sep))) {
          return undefined
        }
        const source = await fs.promises.readFile(args.path, 'utf8')
        const contents = foldLiteChecks(source)
        if (contents === source) return undefined
        return {contents, loader: args.path.endsWith('x') ? 'tsx' : 'ts'}
      })
    },
  }
}
