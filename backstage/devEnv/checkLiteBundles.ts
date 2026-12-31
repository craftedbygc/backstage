/**
 * CI guard: no sequencing code in the Lite bundles.
 *
 * Bundles core-lite and studio-lite from source, the way `yarn cli build`
 * does, and fails if a module that is only for sequencing ends up in either.
 * Needs no build first.
 */
import fs from 'fs'
import path from 'path'
import * as esbuild from 'esbuild'
import {bundleTargets, getBundleConfig} from './bundleConfig'
import type {BundleTarget} from './bundleConfig'

const repoRoot = path.join(__dirname, '../..')

/** Modules that are only for sequencing. */
const SEQUENCING = [
  /^backstage\/core\/src\/sequences\//,
  /^backstage\/core\/src\/(internal\/RemoteSequenceSync|lenis)\.ts$/,
  /^backstage\/core\/src\/sheets\/(attachSheetScrollDriver|backstagePageScroll|sheetGetSequenceFull|sheetPageScrollAndGsapFull)\.ts$/,
  /^backstage\/core\/src\/sheetObjects\/(createSequenceClipsReader|createTracksReader|createTreeReader|sheetObjectSequencedFull|validSequenceTracks)\.ts$/,
  /^backstage\/shared\/src\/(animationLibraries|gsap|paths|sequence)\//,
  /^backstage\/shared\/src\/sheets\/(pageScrollContext|remotePageScrollMetrics)\.ts$/,
  /^backstage\/studio\/src\/(easing|gsap|paths|sequenceClips)\//,
  /^backstage\/studio\/src\/ai\/easing\.ts$/,
  /^backstage\/studio\/src\/panels\/SequenceEditorPanel\//,
  /^backstage\/studio\/src\/propEditors\/(getNearbyKeyframesOfTrack|NextPrevKeyframeCursors|propEdits)\.tsx?$/,
  /^backstage\/studio\/src\/panels\/DetailPanel\/showPropInDetails\.ts$/,
  /^backstage\/studio\/src\/sheets\/syncPageScrollToSequencePosition\.ts$/,
  /^backstage\/studio\/src\/store\/sequenceEditors\//,
  /^packages\/(animejs|gsap)\//,
  /^node_modules\/(animejs|gsap|lenis|timing-function)\//,
]

/**
 * What Lite does need from those folders. The limits are in minified bytes,
 * a little above today's size, so that sequencing code can't come back
 * through one of these files.
 */
const ALLOWED: {[file: string]: {maxBytes: number; why: string}} = {
  'backstage/shared/src/sequence/sequenceVariants.ts': {
    maxBytes: 1700,
    why: 'variants, which Lite has too',
  },
  'backstage/core/src/sequences/BackstageSequenceLite.ts': {
    maxBytes: 500,
    why: 'the `sheet.sequence` that does nothing',
  },
  'backstage/core/src/sequences/LiteSequence.ts': {
    maxBytes: 250,
    why: 'the `sheet.sequence` that does nothing',
  },
  'backstage/shared/src/sequence/trackData.ts': {
    maxBytes: 150,
    why: 'type checks on saved tracks',
  },
  'backstage/shared/src/gsap/gsapSheetObjectKey.ts': {
    maxBytes: 750,
    why: 'names the clips in saved versions',
  },
  'backstage/shared/src/paths/mergePaths.ts': {
    maxBytes: 900,
    why: 'merges the paths of two saved versions',
  },
  'backstage/shared/src/paths/pathValue.ts': {
    maxBytes: 2500,
    why: 'reads the value of a path prop, which Lite saves but does not play',
  },
  'backstage/studio/src/sequenceClips/clipModel.ts': {
    maxBytes: 400,
    why: '"this prop has no clips", for the prop editors',
  },
  'backstage/studio/src/panels/SequenceEditorPanel/layout/sequenceEditorObjectNamespaces.ts':
    {maxBytes: 200, why: 'object folders in the list of changes'},
}

export type BundledModule = {file: string; bytes: number}

/** What is wrong with a Lite bundle, one line per module. */
export function findSequencingModules(modules: BundledModule[]): string[] {
  const problems: string[] = []
  for (const {file, bytes} of modules) {
    if (bytes === 0 || !SEQUENCING.some((pattern) => pattern.test(file))) {
      continue
    }
    const allowed = ALLOWED[file]
    if (!allowed) {
      problems.push(`${file} (${bytes} bytes)`)
    } else if (bytes > allowed.maxBytes) {
      problems.push(
        `${file} (${bytes} bytes, and only ${allowed.maxBytes} are expected: ${allowed.why})`,
      )
    }
  }
  return problems
}

/** The source files that the rules are about, whether or not Lite imports them. */
export function listSourceFiles(): string[] {
  return [
    'backstage/core/src',
    'backstage/shared/src',
    'backstage/studio/src',
    'packages/animejs/src',
    'packages/gsap/src',
  ].flatMap((dir) =>
    fs
      .readdirSync(path.join(repoRoot, dir), {recursive: true})
      .map((file) => `${dir}/${String(file).replaceAll('\\', '/')}`),
  )
}

/** Patterns and exceptions that match none of `files`, e.g. after a rename. */
export function findStaleRules(files: string[]): string[] {
  const known = new Set(files)
  return [
    ...SEQUENCING.filter(
      (pattern) =>
        !pattern.source.startsWith('^node_modules') &&
        !files.some((file) => pattern.test(file)),
    ).map(String),
    ...Object.keys(ALLOWED).filter((file) => !known.has(file)),
  ]
}

async function bundle(target: BundleTarget) {
  const {metafile} = await esbuild.build({
    ...getBundleConfig(target),
    absWorkingDir: repoRoot,
    outfile: 'bundle.js',
    format: 'esm',
    minify: true,
    sourcemap: false,
    write: false,
    metafile: true,
    logLevel: 'error',
  })
  const output = Object.values(metafile!.outputs).find((o) => o.entryPoint)!
  return {
    bytes: output.bytes,
    modules: Object.entries(output.inputs).map(
      ([file, {bytesInOutput}]): BundledModule => ({
        file,
        bytes: bytesInOutput,
      }),
    ),
  }
}

async function main() {
  const targets = bundleTargets.filter((target) => target.backstageLite)
  const bundles = await Promise.all(targets.map(bundle))

  let failed = false
  bundles.forEach(({bytes, modules}, i) => {
    const name = `${targets[i].which}-lite`
    const problems = findSequencingModules(modules)
    if (problems.length === 0) {
      console.log(
        `${name}: no sequencing code (${(bytes / 1024).toFixed(0)} KB minified)`,
      )
      return
    }
    failed = true
    console.error(
      `${name} has sequencing code:\n${problems
        .map((problem) => `  ${problem}`)
        .join('\n')}\n` +
        'Put the code that uses it inside `if (!isBackstageLiteStudio())` (Studio) or `if (!isBackstageLiteMode())` (core). See backstage/devEnv/foldLiteChecks.ts.',
    )
  })

  const stale = findStaleRules(listSourceFiles())
  if (stale.length > 0) {
    failed = true
    console.error(
      `These rules in backstage/devEnv/checkLiteBundles.ts match no file any more:\n${stale
        .map((rule) => `  ${rule}`)
        .join('\n')}`,
    )
  }
  if (failed) process.exit(1)
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
