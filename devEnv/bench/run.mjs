/**
 * Benchmarks of core and dataverse.
 *
 *   node devEnv/bench/run.mjs                       every scenario, this checkout
 *   node devEnv/bench/run.mjs --only play,dv/       those whose name starts so
 *   node devEnv/bench/run.mjs --compare ../other    against another checkout
 *   node devEnv/bench/run.mjs --published           what `yarn cli build` made
 *   node devEnv/bench/run.mjs --runs 9 --jobs 1 --out r.json
 */
import {execFile} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs, promisify} from 'node:util'
import {buildBundle, defaultRoot} from './buildBundle.mjs'

const {values: args} = parseArgs({
  options: {
    only: {type: 'string', default: ''},
    compare: {type: 'string'},
    /** The checkout to measure, if it isn't the one of this script. */
    root: {type: 'string', default: defaultRoot},
    published: {type: 'boolean', default: false},
    runs: {type: 'string', default: '5'},
    /** Scenarios run side by side. More than 3 slow each other down. */
    jobs: {type: 'string', default: '3'},
    out: {type: 'string'},
  },
})
const exec = promisify(execFile)
const scenarioFile = fileURLToPath(new URL('./scenario.mjs', import.meta.url))
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-bench-'))

const versions = [
  ...(args.compare ? [['before', path.resolve(args.compare)]] : []),
  [args.compare ? 'after' : 'this', path.resolve(args.root)],
]
await Promise.all(
  versions.map(([label, root]) =>
    buildBundle({
      root,
      outfile: path.join(outDir, `${label}.cjs`),
      published: args.published,
    }),
  ),
)

const run = async (label, ...scenario) => {
  const {stdout} = await exec(
    process.execPath,
    [
      '--expose-gc',
      // Large enough for a frame's garbage to stay there and be counted
      ...(scenario[0]?.endsWith('-default-flags')
        ? []
        : ['--max-semi-space-size=128', '--min-semi-space-size=64']),
      scenarioFile,
      path.join(outDir, `${label}.cjs`),
      ...scenario,
    ],
    {maxBuffer: 1e8},
  )
  return JSON.parse(stdout.trim().split('\n').at(-1))
}

const median = (list) => list.sort((a, b) => a - b)[list.length >> 1]
const format = (n) => (n >= 100 ? n.toFixed(0) : n.toPrecision(3))
const only = args.only.split(',').filter(Boolean)
const names = (await run(versions[0][0])).filter(
  (name) => only.length === 0 || only.some((prefix) => name.startsWith(prefix)),
)

async function runScenario(name) {
  const samples = Object.fromEntries(versions.map(([label]) => [label, []]))
  // Interleaved, so that a slow moment of the machine hits both versions
  for (let i = 0; i < Number(args.runs); i++) {
    for (const [label] of versions) samples[label].push(await run(label, name))
  }
  return Object.fromEntries(
    Object.entries(samples).map(([label, results]) => [
      label,
      Object.fromEntries(
        Object.keys(results[0])
          .filter((key) => key !== 'sink')
          .map((key) => [key, median(results.map((r) => r[key]))]),
      ),
    ]),
  )
}

const report = {}
const queue = [...names]
await Promise.all(
  Array.from({length: Number(args.jobs)}, async () => {
    for (let name; (name = queue.shift());) {
      report[name] = await runScenario(name)
    }
  }),
)
for (const name of names) {
  console.log(name)
  for (const key of Object.keys(Object.values(report[name])[0])) {
    const numbers = versions.map(([label]) => report[name][label][key])
    const change =
      numbers.length === 2 && numbers[1] > 0
        ? `  ${(numbers[0] / numbers[1]).toFixed(2)}x`
        : ''
    console.log(
      `  ${key.padEnd(24)}${numbers.map(format).join(' -> ')}${change}`,
    )
  }
}
if (args.out) fs.writeFileSync(args.out, JSON.stringify(report, null, 2))
fs.rmSync(outDir, {recursive: true, force: true})
