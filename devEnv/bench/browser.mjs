/**
 * Writes a page per checkout that measures startup and playback in a browser. Open it, then read `window.result` or the title.
 *
 *   node devEnv/bench/browser.mjs <output folder> <checkout> [<checkout>...]
 *   …/<name of the checkout>.html?init=200 | ?play=200&shape=transform&runs=5
 */
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {buildBundle} from './buildBundle.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const [folder, ...roots] = process.argv.slice(2)
fs.mkdirSync(folder, {recursive: true})

const scene = await build({
  entryPoints: [path.join(here, 'scene.mjs')],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'scene',
})

const inline = (code) => code.replace(/<\/script/g, '<\\/script')

async function measure() {
  const params = new URLSearchParams(location.search)
  const objects = Number(params.get('init') ?? params.get('play') ?? 200)
  const options = {objects, shape: params.get('shape') ?? 'transform'}
  const driver = core.createRafDriver({name: 'bench'})
  core.setCoreRafDriver(driver)
  let time = 0
  const tick = () =>
    driver.tick((time = Math.max(time + 1000 / 60, performance.now())))
  let sink = 0
  const consume = (values) => {
    for (const key in values) {
      const value = values[key]
      if (typeof value === 'object') consume(value)
      else if (typeof value === 'number') sink += value
    }
  }
  const state = scene.createState(options)
  // Let the page finish loading, so it doesn't count
  await new Promise((resolve) => setTimeout(resolve, 300))

  const t0 = performance.now()
  const made = scene.createScene(core, options, state)
  const t1 = performance.now()
  for (const object of made.objects) object.onValuesChange(consume)
  const t2 = performance.now()
  await new Promise((resolve) => setTimeout(resolve, 50))
  for (const sheet of made.sheets) {
    sheet.sequence.play({iterationCount: Infinity})
  }
  const t3 = performance.now()
  tick()
  const t4 = performance.now()
  const result = {
    moduleMs: window.moduleMs,
    createMs: t1 - t0,
    subscribeMs: t2 - t1,
    firstFrameMs: t4 - t3,
  }
  if (params.has('play')) {
    // Timers in browsers are coarse, so frames are timed ten at a time
    for (let i = 0; i < 150; i++) tick()
    const times = []
    for (let i = 0; i < 40; i++) {
      const t = performance.now()
      for (let j = 0; j < 10; j++) tick()
      times.push((performance.now() - t) / 10)
      await new Promise((resolve) => setTimeout(resolve))
    }
    times.sort((a, b) => a - b)
    result.frameMs = times[20]
    result.p95Ms = times[38]
  }
  for (const key in result) result[key] = Number(result[key].toFixed(3))
  return result
}

/** Reloads until it has `runs` results, then puts the median of each number in the title and `window.result`. */
async function report() {
  const {search} = location
  const runs = JSON.parse(sessionStorage[search] ?? '[]')
  runs.push(await measure())
  if (runs.length < Number(new URLSearchParams(search).get('runs') ?? 1)) {
    sessionStorage[search] = JSON.stringify(runs)
    location.reload()
    return
  }
  delete sessionStorage[search]
  const median = (list) => list.sort((a, b) => a - b)[list.length >> 1]
  window.result = Object.fromEntries(
    Object.keys(runs[0]).map((key) => [key, median(runs.map((r) => r[key]))]),
  )
  document.title += ': ' + JSON.stringify(window.result)
}

for (const root of roots) {
  const name = path.basename(path.resolve(root))
  const outfile = path.join(folder, `${name}.cjs`)
  await buildBundle({root: path.resolve(root), outfile, minify: true})
  const code = fs.readFileSync(outfile, 'utf8')
  fs.writeFileSync(
    path.join(folder, `${name}.html`),
    `<!doctype html><meta charset="utf-8"><title>${name}</title>
<script>window.t0 = performance.now(); window.module = {exports: {}}</script>
<script>(function (module, exports) {${inline(code)}
})(module, module.exports)</script>
<script>window.moduleMs = performance.now() - t0; window.core = module.exports</script>
<script>${inline(scene.outputFiles[0].text)}</script>
<script>${measure}
${report}
void report()</script>
`,
  )
  fs.rmSync(outfile)
}
