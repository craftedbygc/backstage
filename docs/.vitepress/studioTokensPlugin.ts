import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import type {Plugin} from 'vitepress'

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
)
const tokensFile = path.join(repoRoot, 'backstage/studio/src/styles/tokens.ts')

/**
 * Serves `virtual:studio-tokens.css`: every `--studio-*` token, derived by
 * Studio's own `tokens.ts`. The docs hold no copy of the design system's
 * values, so they follow it when it changes.
 */
export function studioTokensPlugin(): Plugin {
  const id = 'virtual:studio-tokens.css'
  const resolved = `\0${id}`
  return {
    name: 'backstage-docs-studio-tokens',
    resolveId: (source) => (source === id ? resolved : undefined),
    async load(source) {
      if (source !== resolved) return
      this.addWatchFile(tokensFile)
      const {outputFiles} = await build({
        entryPoints: [tokensFile],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
        // Deriving tokens needs none of what the file imports to apply them.
        plugins: [
          {
            name: 'stub-imports',
            setup(b) {
              b.onResolve({filter: /^@unseenco\//}, ({path: stub}) => ({
                path: stub,
                namespace: 'stub',
              }))
              b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({
                contents: 'module.exports = {}',
              }))
            },
          },
        ],
      })
      const {deriveStudioTokens, studioReducedMotionTokens, studioTokensToCss} =
        await import(
          `data:text/javascript;base64,${Buffer.from(
            outputFiles[0].contents,
          ).toString('base64')}`
        )
      const tokens = deriveStudioTokens()
      return `:root{${studioTokensToCss(tokens)}}
@media (prefers-reduced-motion: reduce){:root{${studioTokensToCss(
        studioReducedMotionTokens(tokens),
      )}}}`
    },
  }
}
