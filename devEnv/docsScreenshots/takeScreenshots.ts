/**
 * Takes the pictures of Studio in `docs/shots/` again:
 *
 *   yarn docs:screenshots                 all of them
 *   yarn docs:screenshots easing outline  some
 *
 * The scenes are in `shots.ts`. It uses `yarn playground` when that is running
 * at 8082 (or PLAYGROUND_URL), otherwise it starts its own and stops it after.
 * The browser is your installed Chrome, headless.
 *
 * The pictures are transparent wherever there is no pane: `<Shot>` in the docs
 * puts the backdrop and the shadow behind them.
 */
import {execFileSync, spawn} from 'child_process'
import fs from 'fs'
import path from 'path'
import {chromium} from 'playwright'
import type {Browser} from 'playwright'
import {cutOut, shots} from './shots'
import type {Shot} from './shots'

const root = path.join(__dirname, '../..')
const outDir = path.join(root, 'docs/shots')
const sizesFile = path.join(outDir, 'sizes.json')
const url = process.env.PLAYGROUND_URL ?? 'http://localhost:8082/'

const answers = () =>
  fetch(url).then(
    (res) => res.ok,
    () => false,
  )

async function startPlayground(): Promise<() => void> {
  if (await answers()) return () => {}
  console.log('Starting the playground…')
  const child = spawn('yarn', ['playground'], {
    cwd: root,
    shell: true,
    stdio: 'ignore',
  })
  const stop = () => {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
    } else child.kill()
  }
  for (let i = 0; i < 120; i++) {
    if (await answers()) return stop
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  stop()
  throw new Error(`The playground didn't start at ${url}`)
}

async function take(browser: Browser, name: string, shot: Shot) {
  const viewport = shot.viewport ?? {width: 1280, height: 800}
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    // Studio follows the system; the docs, and their pictures, are dark.
    colorScheme: 'dark',
  })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(15_000)
    await page.goto(new URL(`shared/${shot.demo}`, url).href)
    await page.waitForFunction(() =>
      document.querySelector('#backstagejs-studio-root'),
    )
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1200)
    const kept = await shot.scene(page)
    const clip = await cutOut(page, kept || [])
    await page.waitForTimeout(300)
    const png = await page.screenshot({
      omitBackground: true,
      ...(clip && {clip: within(clip, viewport)}),
    })
    // Chrome encodes the WebP, so this needs no image library.
    const {data, width, height} = await page.evaluate(async (base64) => {
      const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob()
      const bitmap = await createImageBitmap(blob)
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
      const webp = await canvas.convertToBlob({
        type: 'image/webp',
        quality: 0.9,
      })
      const bytes = new Uint8Array(await webp.arrayBuffer())
      let binary = ''
      for (const byte of bytes) binary += String.fromCharCode(byte)
      return {data: btoa(binary), width: bitmap.width, height: bitmap.height}
    }, png.toString('base64'))
    fs.writeFileSync(
      path.join(outDir, `${name}.webp`),
      new Uint8Array(Buffer.from(data, 'base64')),
    )
    return {width: width / 2, height: height / 2}
  } finally {
    await context.close()
  }
}

type Box = {x: number; y: number; width: number; height: number}

function within(box: Box, viewport: {width: number; height: number}): Box {
  const x = Math.max(0, Math.floor(box.x))
  const y = Math.max(0, Math.floor(box.y))
  return {
    x,
    y,
    width: Math.min(viewport.width, Math.ceil(box.x + box.width)) - x,
    height: Math.min(viewport.height, Math.ceil(box.y + box.height)) - y,
  }
}

async function main() {
  const wanted = process.argv.slice(2)
  const unknown = wanted.filter((name) => !(name in shots))
  if (unknown.length) {
    throw new Error(
      `No picture named ${unknown.join(', ')}. There are: ${Object.keys(shots).join(', ')}`,
    )
  }
  const names = wanted.length ? wanted : Object.keys(shots)
  fs.mkdirSync(outDir, {recursive: true})
  const stop = await startPlayground()
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--hide-scrollbars', '--enable-unsafe-swiftshader'],
  })
  const failed: string[] = []
  const sizes: Record<string, {width: number; height: number}> = fs.existsSync(
    sizesFile,
  )
    ? JSON.parse(fs.readFileSync(sizesFile, 'utf8'))
    : {}
  try {
    // Three at a time: each is a page with Studio on it, some with WebGL.
    const queue = [...names]
    const worker = async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        try {
          sizes[name] = await take(browser, name, shots[name])
          console.log(`  ${name}`)
        } catch (e) {
          failed.push(name)
          console.error(
            `  ${name} failed: ${(e as Error).message.split('\n')[0]}`,
          )
        }
      }
    }
    await Promise.all([worker(), worker(), worker()])
  } finally {
    await browser.close()
    stop()
  }
  const sorted = Object.fromEntries(
    Object.keys(shots)
      .filter((name) => sizes[name])
      .map((name) => [name, sizes[name]]),
  )
  fs.writeFileSync(sizesFile, `${JSON.stringify(sorted, null, 2)}\n`)
  if (failed.length) process.exitCode = 1
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
