/**
 * Builds api-extractor doc models for Backstage public packages and runs
 * @microsoft/api-documenter to emit Markdown under docs/api/ (served at /docs/api/).
 */
import {execSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {fixApiDocumenterMarkdownFiles} from './fix-api-documenter-markdown.mjs'
import {hideUnreleasedApi} from './hide-unreleased-api.mjs'

const docsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const root = path.resolve(docsDir, '..')

function run(command, options = {}) {
  execSync(command, {
    cwd: root,
    stdio: 'inherit',
    env: {...process.env, ...options.env},
  })
}

/**
 * Runs api-documenter over the doc models in `.temp/api` and post-processes
 * the Markdown into `outputDir`. The models must already exist: the docs
 * build makes them below, and `yarn cli build` makes them as part of each
 * package's `build`. Also used by `packages/backstage/devEnv/packageDocs.ts`.
 */
export function renderApiMarkdown(outputDir) {
  const apiJsonDir = path.join(root, '.temp', 'api')
  fs.rmSync(outputDir, {recursive: true, force: true})
  console.log(`Running api-documenter → ${outputDir}`)
  run(
    `yarn api-documenter markdown --input-folder "${apiJsonDir}" --output-folder "${outputDir}"`,
  )
  console.log('Post-processing api-documenter Markdown (table + fence fixes)…')
  fixApiDocumenterMarkdownFiles(outputDir)
  hideUnreleasedApi(outputDir)
}

function buildDocModels() {
  console.log('Building TypeScript declarations for @unseenco/backstage and studio…')
  run('yarn workspace backstage run build:ts')

  console.log('Generating api-extractor doc models (core, studio)…')
  run('yarn workspace backstage run build:api-json')

  for (const workspace of [
    '@unseenco/backstage-threejs',
    '@unseenco/backstage-dataverse',
    '@unseenco/backstage-gsap',
    '@unseenco/backstage-animejs',
    '@unseenco/backstage-react',
    '@unseenco/backstage-dev-server',
  ]) {
    console.log(`Building ${workspace} (types + api model)…`)
    run(`yarn workspace ${workspace} run build:ts`)
    run(`yarn workspace ${workspace} run build:api-json`)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  // `--render-only <dir>`: models already built (e.g. by `yarn cli build`).
  if (process.argv[2] === '--render-only') {
    renderApiMarkdown(path.resolve(process.argv[3]))
  } else {
    buildDocModels()
    renderApiMarkdown(path.join(docsDir, 'api'))
    console.log('API reference Markdown generated.')
  }
}
