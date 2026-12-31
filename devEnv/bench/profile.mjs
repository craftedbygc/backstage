/**
 * Where a scenario spends its time: functions by their own time, and by the
 * time of all they call.
 *
 *   node devEnv/bench/profile.mjs play/200x10 [rows] [root]
 */
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildBundle, defaultRoot} from './buildBundle.mjs'

const [scenario, rows = '25', root = defaultRoot] = process.argv.slice(2)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-profile-'))
const outfile = path.join(dir, 'bundle.cjs')
await buildBundle({root: path.resolve(root), outfile})
execFileSync(process.execPath, [
  '--expose-gc',
  '--cpu-prof',
  '--cpu-prof-interval=100',
  `--cpu-prof-dir=${dir}`,
  '--max-semi-space-size=32',
  fileURLToPath(new URL('./scenario.mjs', import.meta.url)),
  outfile,
  scenario,
])
const file = fs.readdirSync(dir).find((f) => f.endsWith('.cpuprofile'))
const {nodes, samples, timeDeltas} = JSON.parse(
  fs.readFileSync(path.join(dir, file), 'utf8'),
)
const lines = fs.readFileSync(outfile, 'utf8').split('\n')
const byId = new Map(nodes.map((n) => [n.id, n]))
for (const n of nodes) for (const c of n.children ?? []) byId.get(c).parent = n
const labelOf = ({callFrame: {functionName, url, lineNumber}}) =>
  url.endsWith('bundle.cjs')
    ? `${functionName || '(anonymous)'}:${lineNumber + 1}`
    : functionName || '(anonymous)'

const own = new Map()
const total = new Map()
let sum = 0
const add = (map, key, us) => map.set(key, (map.get(key) ?? 0) + us)
samples.forEach((id, i) => {
  const us = timeDeltas[i]
  const node = byId.get(id)
  const label = labelOf(node)
  if (label === '(idle)' || label === '(program)') return
  sum += us
  add(own, label, us)
  const seen = new Set()
  for (let n = node; n; n = n.parent) {
    const l = labelOf(n)
    if (!seen.has(l)) add(total, l, us)
    seen.add(l)
  }
})
const print = (title, map) => {
  console.log(`\n${title} (of ${(sum / 1000).toFixed(0)} ms)`)
  for (const [label, us] of [...map]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Number(rows))) {
    const line = Number(label.split(':').at(-1))
    const code = line ? lines[line - 1].trim().slice(0, 70) : ''
    console.log(
      `${((us / sum) * 100).toFixed(1).padStart(6)}%  ${label.padEnd(44)} ${code}`,
    )
  }
}
print('Own time', own)
print('Total time', total)
fs.rmSync(dir, {recursive: true, force: true})
