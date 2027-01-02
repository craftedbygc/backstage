/**
 * The pictures of Studio in the docs, by the name `<Shot>` uses: which demo to
 * open and what to do before the picture is taken.
 *
 * `?embed=` opens a demo with only those panes and its saved values, whatever
 * was changed in it before (`packages/playground/src/kit/embed.ts`).
 */
import fs from 'fs'
import path from 'path'
import type {Locator, Page} from 'playwright'

type Box = {x: number; y: number; width: number; height: number}

export type Shot = {
  /** The demo's folder, with its query. */
  demo: string
  viewport?: {width: number; height: number}
  /** Sets the scene; returns the parts to keep, or nothing for all of it. */
  scene(page: Page): Promise<Locator[] | void>
}

const studio = (page: Page, selector: string): Locator =>
  page.locator(`#backstagejs-studio-root ${selector}`)
const testId = (page: Page, id: string) =>
  studio(page, `[data-testid="${id}"]`).first()
const label = (page: Page, name: string) =>
  studio(page, `[aria-label="${name}"]`).first()

const outline = (page: Page) => studio(page, 'aside[aria-label="Outline"]')
const details = (page: Page) => studio(page, 'aside[aria-label="Details"]')
const popover = (page: Page) =>
  studio(page, '[class*="Popover_"][class*="_surface"]').first()
/** The pane that has it: its background and rounded corners are the pane's. */
const paneOf = (page: Page, selector: string) =>
  studio(page, '[class*="DockedLayout"][class*="_pane"]')
    .filter({has: page.locator(selector)})
    .last()
const outlinePane = (page: Page) => paneOf(page, 'aside[aria-label="Outline"]')
const detailsPane = (page: Page) => paneOf(page, 'aside[aria-label="Details"]')

/** Selects an object by its name in the outline. */
const select = (page: Page, name: string, nth = 0) =>
  outline(page).getByText(name, {exact: true}).nth(nth).click()

/** Drags from the view's top right corner, where a scene has nothing to grab. */
async function dragInView(
  page: Page,
  dx: number,
  dy: number,
  button: 'left' | 'right' = 'left',
) {
  await page.mouse.move(1180, 120)
  await page.mouse.down({button})
  await page.mouse.move(1180 + dx, 120 + dy, {steps: 12})
  await page.mouse.up({button})
  await page.waitForTimeout(400)
}

async function zoomOut(page: Page, steps: number) {
  await page.mouse.move(1180, 120)
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(60)
  }
  await page.waitForTimeout(400)
}

const box = async (locator: Locator): Promise<Box> => {
  const found = await locator.boundingBox()
  if (!found) throw new Error('Nothing to take a picture of')
  return found
}

/** The smallest box that holds all of them. */
const spanning = (...boxes: Box[]): Box => {
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  }
}

/**
 * Makes everything but the panes transparent, and with `kept` everything but
 * those. Returns the part of the window they take up.
 */
export async function cutOut(
  page: Page,
  kept: Locator[],
): Promise<Box | undefined> {
  for (const part of kept) {
    await part.evaluate((el) => el.setAttribute('data-kept', ''))
  }
  await page.evaluate((all) => {
    const others = ':not([data-kept], [data-kept] *)'
    const inStudio = document.createElement('style')
    inStudio.textContent = all
      ? // It rounds the page's corners by painting around them.
        '[class*="DockedLayout"][class*="_viewport"] {box-shadow: none !important}'
      : `*${others} {visibility: hidden !important}
         [data-kept] {visibility: visible !important}
         [data-kept]:not([role="menu"]) {box-shadow: var(--studio-edge) !important}`
    document
      .querySelector('#backstagejs-studio-root')!
      .shadowRoot!.append(inStudio)
    const corner = getComputedStyle(
      document.querySelector('#backstagejs-studio-root')!,
    ).getPropertyValue('--studio-pane-r')
    const inPage = document.createElement('style')
    // The gradient keeps the body's own background from filling the window.
    inPage.textContent = `html {background: linear-gradient(#0000, #0000) !important}
      ${
        all
          ? `body {border-radius: ${corner}} .pg-shell {clip-path: inset(0 round ${corner})}`
          : // Not what Studio holds: an extension's pane is a child of its root.
            'body, body :not(#backstagejs-studio-root, #backstagejs-studio-root *) {visibility: hidden !important}'
      }`
    document.head.append(inPage)
  }, kept.length === 0)
  if (kept.length) return spanning(...(await Promise.all(kept.map(box))))
}

/** Types a value into the prop's number field in Details. */
async function setNumber(page: Page, prop: string, value: string) {
  const field = details(page)
    .locator('[data-detail-prop-chip]')
    .filter({has: page.getByText(prop, {exact: true})})
    .locator('[data-number-value]')
    .first()
  // By position: the number's own field lies over it and takes the press.
  const {x, y, width, height} = await box(field)
  await page.mouse.click(x + width / 2, y + height / 2)
  await page.keyboard.press('Control+A')
  await page.keyboard.type(value)
  await page.keyboard.press('Enter')
}

/** Moves the playhead by clicking the ruler above the keyframes. */
async function seek(page: Page, second: number) {
  const pause = label(page, 'Pause')
  if (await pause.isVisible()) await pause.click()
  const mark = await box(
    studio(page, 'span').getByText(`${second}s`, {exact: true}).first(),
  )
  await page.mouse.click(mark.x + 1, mark.y + mark.height / 2)
}

/** Numbered badges for a picture that a list explains. */
async function number(page: Page, places: Array<{x: number; y: number}>) {
  await page.evaluate((all) => {
    all.forEach(({x, y}, i) => {
      const badge = document.createElement('div')
      badge.textContent = String(i + 1)
      badge.style.cssText = `position:fixed;left:${x - 18}px;top:${y - 18}px;
        width:36px;height:36px;border-radius:50%;z-index:2147483647;
        display:grid;place-items:center;background:#eaddcd;color:#111;
        font:600 18px/1 Geist,sans-serif;box-shadow:0 2px 10px #000a`
      document.body.append(badge)
    })
  }, places)
}

/** Calls a tool the way an agent does, on the tab the page is in. */
async function agent(
  page: Page,
  calls: Array<[tool: string, args: Record<string, unknown>]>,
) {
  const tokenFile = path.join(
    __dirname,
    '../../packages/playground/.backstage/mcp-token',
  )
  const request = async (method: string, params: unknown) => {
    const res = await fetch(new URL('/__backstage/mcp', page.url()), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${fs.readFileSync(tokenFile, 'utf8').trim()}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method,
        params,
      }),
    })
    const {result, error} = await res.json()
    if (error || result.isError) {
      throw new Error(`${method}: ${JSON.stringify(error ?? result.content)}`)
    }
    return result
  }
  const call = async (name: string, input: unknown) => {
    const result = await request('tools/call', {name, arguments: input})
    return JSON.parse(result.content[0].text)
  }
  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: {name: 'claude-code', version: '1'},
  })
  const listed = await call('listSessions', {})
  const own = (
    listed.sessions as Array<{sessionId: string; pageUrl: string}>
  ).find(({pageUrl}) => pageUrl === page.url())
  if (!own) throw new Error(`Not in ${JSON.stringify(listed)}`)
  await call('useSession', {sessionId: own.sessionId})
  for (const [tool, args] of calls) await call(tool, args)
}

/** Saves a version as someone reviewing the site. */
async function saveVersion(page: Page, name: string) {
  // The demo's own access key, for the versions server in the playground.
  await page.getByRole('button', {name: 'Use it'}).click()
  await page.waitForTimeout(600)
  await testId(page, 'GlobalToolbar-SaveVersionButton').click()
  const fields = studio(page, '[data-testid="SaveVersionPopover"] input')
  await fields.nth(0).fill('Ines Varga')
  await fields.nth(1).fill(name)
  await studio(page, '[data-testid="SaveVersionPopover"] button')
    .getByText('Save version', {exact: true})
    .click()
  await testId(page, 'SaveVersionPopover').waitFor({state: 'hidden'})
  await testId(page, 'Toast').waitFor({state: 'hidden'})
}

export const shots: Record<string, Shot> = {
  tour: {
    demo: 'sequencing/?embed=outline,details,sequencer',
    async scene(page) {
      await seek(page, 8)
      await select(page, 'Word')
      const [left, right] = [await box(outline(page)), await box(details(page))]
      const bar = await box(label(page, 'Jump to start'))
      await number(page, [
        {x: 330, y: 24},
        {x: left.x + left.width - 26, y: left.y + left.height - 26},
        {x: left.x + left.width + 32, y: left.y + 32},
        {x: right.x + 26, y: right.y + right.height - 26},
        {x: bar.x - 40, y: bar.y + bar.height / 2},
      ])
    },
  },
  'guided-tour': {
    demo: 'sequencing/?embed=outline,details&backstage-tour',
    viewport: {width: 1280, height: 640},
    async scene(page) {
      await select(page, 'Panel')
      const tour = testId(page, 'Tour')
      while ((await tour.getAttribute('data-step')) !== 'details') {
        await testId(page, 'Tour-Next').click()
      }
      await page.waitForTimeout(400)
      return [detailsPane(page), tour, testId(page, 'TourRing')]
    },
  },
  outline: {
    demo: 'threejs-scenes/?embed=outline',
    viewport: {width: 1280, height: 620},
    async scene(page) {
      await select(page, 'Rings')
      return [outlinePane(page)]
    },
  },
  details: {
    demo: 'prop-types/?embed=outline,details',
    viewport: {width: 1280, height: 640},
    async scene(page) {
      await select(page, 'Style')
      return [detailsPane(page)]
    },
  },
  easing: {
    demo: 'sequencing/?embed=sequencer',
    async scene(page) {
      await seek(page, 3)
      // The line between two keyframes.
      await studio(page, '[class*="KeyframeRowUI"][class*="spanHit"]')
        .nth(2)
        .click()
      return [popover(page)]
    },
  },
  'graph-editor': {
    demo: 'sequencing/?embed=sequencer',
    viewport: {width: 1280, height: 900},
    async scene(page) {
      await seek(page, 2)
      // Make the sequencer taller: drag its top edge.
      const edge = (await box(label(page, 'Jump to start'))).y - 6
      await page.mouse.move(700, edge)
      await page.mouse.down()
      await page.mouse.move(700, edge - 230, {steps: 5})
      await page.mouse.up()
      const show = studio(page, '[aria-label="Show in graph editor"]')
      // `Word / tracking`, then `Weight / position`: a shown one leaves the list.
      await show.nth(1).click()
      await show.nth(3).click()
      return [paneOf(page, '[aria-label="Jump to start"]')]
    },
  },
  'camera-path': {
    demo: 'camera-paths/?embed=outline,sequencer',
    async scene(page) {
      await select(page, 'Fly through')
      await label(page, 'Orbit camera').click()
      // From above and side on, so that the whole path shows.
      await dragInView(page, -125, 200)
      await zoomOut(page, 9)
      await dragInView(page, 60, 95, 'right')
      await studio(page, '[data-kind]')
        .filter({hasText: 'Fly through'})
        .last()
        .click({position: {x: 26, y: 12}})
      await page.waitForTimeout(800)
    },
  },
  'add-object': {
    demo: 'objects-made-in-studio/?embed=outline',
    viewport: {width: 1280, height: 560},
    async scene(page) {
      await testId(page, 'OutlinePanel-NewObject').click({force: true})
      const menu = studio(page, '[role="menu"]').first()
      await menu.waitFor()
      return [outlinePane(page), menu]
    },
  },
  viewport: {
    demo: 'objects-made-in-studio/?embed=outline,details',
    async scene(page) {
      await label(page, 'Orbit camera').click()
      await select(page, 'Ring')
      await page.waitForTimeout(800)
    },
  },
  'page-size': {
    demo: 'feature-grid/?embed=outline,details',
    viewport: {width: 1280, height: 860},
    async scene(page) {
      await testId(page, 'DevicePreview-MenuButton').click()
      await studio(page, '[role^="menuitem"]')
        .getByText(/^Phone/)
        .click()
      await page.waitForTimeout(800)
    },
  },
  settings: {
    demo: 'sequencing/?embed=details',
    viewport: {width: 1280, height: 700},
    async scene(page) {
      await testId(page, 'GlobalToolbar-SettingsButton').click()
      return [paneOf(page, '[data-testid="SettingsPanel"]')]
    },
  },
  shortcuts: {
    demo: 'sequencing/?embed=details',
    viewport: {width: 1280, height: 920},
    async scene(page) {
      await testId(page, 'GlobalToolbar-SettingsButton').click()
      await testId(page, 'SettingsPanel-ShortcutsButton').click()
      // Versions aren't released yet.
      await studio(page, '[data-shortcut="toggleVersions"]').evaluate((row) =>
        row.remove(),
      )
      return [studio(page, '[data-testid="ShortcutsDialog"]')]
    },
  },
  'merged-panes': {
    demo: 'studio-api/?embed=outline,details',
    viewport: {width: 1280, height: 620},
    async scene(page) {
      await page.getByRole('button', {name: 'Open both panes'}).click()
      await testId(page, 'DockedLayout-ToggleButton').click()
      await details(page).getByLabel('Combine all panes').click()
      const merged = testId(page, 'MergedPane')
      await merged.getByRole('tab', {name: 'Outline'}).click()
      await select(page, 'B3')
      await merged.getByRole('tab', {name: 'Details'}).click()
      // Off the bar: pointing at it shows the resize handles.
      await page.mouse.move(1200, 600)
      return [merged]
    },
  },
  'single-pane': {
    demo: 'backstage-lite/?layout=single-pane&embed=details',
    viewport: {width: 1280, height: 640},
    async scene(page) {
      const pane = testId(page, 'SinglePane')
      await pane.getByRole('button', {name: 'Light', exact: true}).click()
      await page.mouse.move(300, 300)
      return [pane]
    },
  },
  publish: {
    demo: 'publishing/',
    async scene(page) {
      await select(page, 'Orb')
      await setNumber(page, 'rotation', '18')
      await testId(page, 'GlobalToolbar-PublishButton').click()
      // Never confirmed: that would write the demo's state file.
      await testId(page, 'GlobalToolbar-PublishConfirm').waitFor()
      return [popover(page)]
    },
  },
  conflict: {
    demo: 'publishing/',
    async scene(page) {
      await page.getByRole('button', {name: /teammate/}).click()
      const dialog = testId(page, 'StateConflictDialog')
      await dialog.waitFor()
      return [dialog]
    },
  },
  versions: {
    demo: 'remote-versions/?mode=remote&server',
    async scene(page) {
      await select(page, 'Badge')
      await setNumber(page, 'x', '700')
      await saveVersion(page, 'Badge nearer the edge')
      await studio(page, 'button').getByText('Versions', {exact: true}).click()
      await testId(page, 'VersionsPanel-Row').waitFor()
      return [paneOf(page, '[data-testid="VersionsPanel"]')]
    },
  },
  'publish-request': {
    demo: 'remote-versions/?mode=remote&server',
    async scene(page) {
      await select(page, 'Badge')
      await setNumber(page, 'rotation', '-8')
      await saveVersion(page, 'Badge tilted the other way')
      await studio(page, 'button').getByText('Versions', {exact: true}).click()
      await testId(page, 'VersionsPanel-Row').click()
      await testId(page, 'VersionsPanel-Request-Button').click()
      return [paneOf(page, '[data-testid="VersionsPanel"]')]
    },
  },
  'agent-preview': {
    demo: 'sequencing/?embed=sequencer',
    async scene(page) {
      await seek(page, 1)
      await agent(page, [
        [
          'animateProp',
          {
            object: 'Sequencing::Ident::Word',
            propPath: 'rotate',
            keyframes: [
              {time: 0, value: -12},
              {time: 1.2, value: 0},
            ],
          },
        ],
        [
          'setStatic',
          {object: 'Sequencing::Ident::Echo', propPath: 'gap', value: 28},
        ],
      ])
      await testId(page, 'AiBar-Toggle').click()
    },
  },
  'connect-agent': {
    demo: 'sequencing/?embed=outline',
    async scene(page) {
      await agent(page, [['describeProject', {projectId: 'Sequencing'}]])
      await testId(page, 'GlobalToolbar-AgentButton').click()
      return [popover(page)]
    },
  },
  'details-buttons': {
    demo: 'studio-api/?embed=outline,details',
    viewport: {width: 1280, height: 560},
    async scene(page) {
      await select(page, 'B1')
      await testId(page, 'DetailPanel-Buttons').waitFor()
      return [detailsPane(page)]
    },
  },
  theme: {
    demo: `sequencing/?embed=outline,details,sequencer&select=Ident::Weight&theme=${encodeURIComponent(
      // The first example on the page.
      JSON.stringify({
        accent: '#5b6cff',
        radius: 4,
        rowHeight: 28,
        dark: {panel: '#10131c'},
        light: {panel: '#fbfaf7'},
      }),
    )}`,
    async scene(page) {
      await seek(page, 2)
    },
  },
  gradient: {
    demo: 'custom-props/?embed=outline,details&select=Campaign::Light',
    viewport: {width: 1280, height: 480},
    async scene(page) {
      await label(page, 'Edit gradient').click()
      await label(page, 'Colour 2 of 3').focus()
      await page.waitForTimeout(400)
      return [detailsPane(page), popover(page)]
    },
  },
  'custom-props': {
    demo: 'custom-props/?embed=outline,details',
    viewport: {width: 1280, height: 400},
    async scene(page) {
      await select(page, 'Photo')
      await page.waitForTimeout(400)
      return [detailsPane(page)]
    },
  },
  'custom-pane': {
    demo: 'studio-api/?embed=outline,details',
    viewport: {width: 1280, height: 560},
    async scene(page) {
      await page.getByRole('button', {name: 'Open both panes'}).click()
      await page.waitForTimeout(400)
      await select(page, 'B3')
      return [
        paneOf(page, '[data-testid="backstage-pane-content-shuffler #1"]'),
        detailsPane(page),
      ]
    },
  },
}
