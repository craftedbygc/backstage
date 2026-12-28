/**
 * Writes version-matched docs for coding agents into `dist/docs/`:
 *
 * - `guide/**`: `docs/guide/**` as plain Markdown with relative `.md` links
 * - `api/**`: the api-documenter Markdown, rendered from the doc models in
 *   `.temp/api` that `yarn cli build` has already produced
 * - `AGENTS.md`: `docs/agents/header.md` plus a file map, kept small enough
 *   to stay in an agent's context
 */
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  buildAgentIndex,
  readApiPackages,
  readGuidePages,
  relativeLinkMapper,
  rewriteLinks,
} from '../../../devEnv/agentDocs'

/** The evals favour a compact index; fail the build if it grows past this. */
const maxIndexBytes = 10 * 1024

export function buildPackageDocs(opts: {
  monorepoRoot: string
  packageRoot: string
  version: string
}) {
  const docsRoot = path.join(opts.monorepoRoot, 'docs')
  const outDir = path.join(opts.packageRoot, 'dist/docs')
  fs.rmSync(outDir, {recursive: true, force: true})

  const guidePages = readGuidePages(docsRoot)
  for (const page of guidePages) {
    const out = path.join(outDir, page.path)
    fs.mkdirSync(path.dirname(out), {recursive: true})
    fs.writeFileSync(
      out,
      rewriteLinks(page.markdown, page.path, relativeLinkMapper(page.path)),
    )
  }

  const apiDir = path.join(outDir, 'api')
  execFileSync(
    process.execPath,
    [
      path.join(docsRoot, 'scripts/generate-api-reference.mjs'),
      '--render-only',
      apiDir,
    ],
    {cwd: opts.monorepoRoot, stdio: ['ignore', 'ignore', 'inherit']},
  )
  for (const file of fs.readdirSync(apiDir)) {
    const page = path.join(apiDir, file)
    if (/^---\nhidden: true\n/.test(fs.readFileSync(page, 'utf8'))) {
      fs.rmSync(page)
    }
  }
  const apiPackages = readApiPackages(apiDir)
  if (apiPackages.length === 0) {
    throw new Error(
      'No API reference Markdown was generated. Are the .temp/api doc models built?',
    )
  }

  const index = buildAgentIndex({
    header: fs.readFileSync(path.join(docsRoot, 'agents/header.md'), 'utf8'),
    guidePages,
    apiPackages,
    link: (docPath) => `./${docPath}`,
    plainPaths: true,
    version: opts.version,
    apiMemberPattern:
      'Member pages are `api/<package>.<member>.md`, e.g. `api/backstage-core.getproject.md`; the package pages link to them.',
  })
  const size = Buffer.byteLength(index)
  if (size > maxIndexBytes) {
    throw new Error(
      `dist/docs/AGENTS.md is ${size} bytes; keep it under ${maxIndexBytes} (trim docs/agents/header.md).`,
    )
  }
  fs.writeFileSync(path.join(outDir, 'AGENTS.md'), index)
  console.log(
    `  wrote dist/docs (${guidePages.length} guide pages, ${
      fs.readdirSync(apiDir).length
    } API pages, AGENTS.md ${size} bytes)`,
  )
}
