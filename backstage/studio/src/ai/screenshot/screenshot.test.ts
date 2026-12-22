/*
 * @jest-environment jsdom
 */
// jsdom draws nothing, so the pixels are checked in a browser and these cover
// the rest: arguments, the playhead, errors, what is left out and reported.
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {CloneOptions} from './clonePage'
import type * as TestUtils from '@unseenco/backstage-shared/testUtils'
import type * as RelayProtocol from '@unseenco/backstage-shared/relayProtocol'
import type * as ActiveSequence from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import type * as CallRunner from '@unseenco/backstage/studio/ai/callRunner'
import type * as RunTool from '@unseenco/backstage/studio/ai/runTool'
import type * as Capture from './capture'
import type * as ClonePage from './clonePage'

jest.mock('./capture', () => ({
  ...jest.requireActual('./capture'),
  atEndOfFrame: jest.fn(async (fn: () => unknown) => fn()),
  capture: jest.fn(),
}))

// Required, not imported: imports would run before the mock above is set.
const {setupTestSheet} =
  require('@unseenco/backstage-shared/testUtils') as typeof TestUtils
const {RELAY_MAX_MESSAGE_LENGTH} =
  require('@unseenco/backstage-shared/relayProtocol') as typeof RelayProtocol
const {getStudioSequence} =
  require('@unseenco/backstage/studio/utils/activeSequenceVariant') as typeof ActiveSequence
const {describeCallForActivity} =
  require('@unseenco/backstage/studio/ai/callRunner') as typeof CallRunner
const {runTool, runToolSync} =
  require('@unseenco/backstage/studio/ai/runTool') as typeof RunTool
const captureModule = require('./capture') as typeof Capture
const {clonePage, PageTooLargeError} =
  require('./clonePage') as typeof ClonePage

const capture = captureModule.capture as jest.Mock
const {CaptureError, describePixels, encode, MAX_IMAGE_LENGTH} = captureModule

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

const shot = {
  image: {data: 'AAAA', mimeType: 'image/jpeg'},
  width: 1200,
  height: 750,
  notCaptured: [] as string[],
  warnings: [] as string[],
}

describeFull('the screenshot tool', () => {
  const setup = async () => {
    const {studio, sheet, project} = await setupTestSheet({
      staticOverrides: {byObject: {}},
      sequence: {
        type: 'PositionalSequence',
        length: 10,
        subUnitsPerUnit: 30,
        tracksByObject: {},
      },
    } as $IntentionalAny)
    const sequence = getStudioSequence(sheet)
    sequence.position = 1
    const {projectId} = project.address
    const run = async (args: object = {}) =>
      (await runTool('screenshot', args, {studio})) as $IntentionalAny
    return {studio, sequence, projectId, run}
  }

  beforeEach(() => {
    capture.mockReset().mockResolvedValue(shot)
  })

  test('shows the page as it is by default', async () => {
    const {run, sequence} = await setup()
    const {ok, result} = await run()
    expect(ok).toBe(true)
    expect(result).toMatchObject({image: shot.image, area: 'page'})
    expect(result.time).toBeUndefined()
    expect(capture.mock.calls[0][0]).toMatchObject({
      area: 'page',
      maxSize: 1200,
    })
    expect(sequence.position).toBe(1)
  })

  test('shows the asked time, then puts the playhead back', async () => {
    const {run, sequence, projectId} = await setup()
    let during
    capture.mockImplementation(async () => {
      during = sequence.position
      return shot
    })
    const {result} = await run({projectId, time: 4})
    expect(during).toBe(4)
    expect(result).toMatchObject({sheetId: 'Sheet', time: 4})
    expect(sequence.position).toBe(1)
  })

  test('puts the playhead back after a failure too', async () => {
    const {run, sequence, projectId} = await setup()
    capture.mockRejectedValue(new CaptureError('NO_CANVAS', 'none', 'try page'))
    expect(await run({projectId, time: 4, area: 'canvas'})).toEqual({
      ok: false,
      error: {code: 'NO_CANVAS', message: 'none', hint: 'try page'},
    })
    expect(sequence.position).toBe(1)
  })

  test('leaves the playhead where the person moved it meanwhile', async () => {
    const {run, sequence, projectId} = await setup()
    capture.mockImplementation(async () => {
      sequence.position = 7
      return shot
    })
    await run({projectId, time: 4})
    expect(sequence.position).toBe(7)
  })

  test('puts the playhead back when the sequence takes another position', async () => {
    const {run, sequence, projectId} = await setup()
    // A sequence that only stops on whole frames.
    const {get, set} = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(sequence),
      'position',
    )!
    Object.defineProperty(sequence, 'position', {
      get: () => get!.call(sequence),
      set: (v: number) => set!.call(sequence, Math.round(v * 30) / 30),
    })
    const {result} = await run({projectId, time: 4.01})
    expect(result.time).toBe(4)
    expect(result.warnings[0]).toMatch('This shows 4.00s, not 4.01s')
    expect(sequence.position).toBe(1)
  })

  test('a nudge leaves no trace, even when the capture then fails', async () => {
    const {run, sequence, projectId} = await setup()
    capture.mockImplementation(async ({nudge}) => {
      nudge()
      expect(sequence.position).toBeCloseTo(0.999)
      throw new CaptureError('PAGE_NOT_VISIBLE', 'hidden')
    })
    await run({projectId})
    expect(sequence.position).toBe(1)
    await run({projectId, time: 1})
    // Nor does the frame that would have undone it come late.
    sequence.position = 2
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(sequence.position).toBe(2)
  })

  test('pauses a sequence that plays, says so, and puts it back', async () => {
    const {run, sequence, projectId} = await setup()
    jest.spyOn(sequence, 'playing', 'get').mockReturnValueOnce(true)
    const {result} = await run({projectId, time: 4})
    expect(result.warnings).toEqual([
      'The sequence was playing; it is paused now',
    ])
    expect(sequence.position).toBe(1)
  })

  test('refuses arguments it cannot follow', async () => {
    const {run, projectId} = await setup()
    const code = async (args: object) => (await run(args)).error?.code
    expect(await code({time: 1})).toBe('INVALID_ARGS')
    expect(await code({projectId, time: 11})).toBe('OUT_OF_RANGE')
    expect(await code({projectId, time: -1})).toBe('INVALID_ARGS')
    expect(await code({maxSize: 9000})).toBe('INVALID_ARGS')
    expect(await code({projectId: 'nope'})).toBe('PROJECT_NOT_FOUND')
    expect(capture).not.toHaveBeenCalled()
  })

  test('says so when the tab is in the background', async () => {
    const {run} = await setup()
    const spy = jest
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('hidden')
    expect((await run()).error.code).toBe('PAGE_NOT_VISIBLE')
    spy.mockRestore()
    expect(capture).not.toHaveBeenCalled()
  })

  test('passes on what is missing, within what a relay message can hold', async () => {
    const {run} = await setup()
    capture.mockResolvedValue({
      ...shot,
      image: {data: 'A'.repeat(MAX_IMAGE_LENGTH), mimeType: 'image/jpeg'},
      notCaptured: Array.from({length: 500}, () => 'x'.repeat(250)),
      warnings: ['flat'],
    })
    const res = await run()
    expect(res.result.notCaptured).toHaveLength(31)
    expect(res.result.notCaptured[30]).toBe('and 470 more')
    expect(res.result.warnings).toEqual(['flat'])
    expect(JSON.stringify(res).length).toBeLessThan(RELAY_MAX_MESSAGE_LENGTH)
  })

  test('needs the async runTool, and tells the person it ran', async () => {
    const {studio, run} = await setup()
    expect(runToolSync('screenshot', {}, {studio})).toMatchObject({
      ok: false,
      error: {code: 'UNSUPPORTED'},
    })
    expect(
      describeCallForActivity({name: 'screenshot'}, await run())?.text,
    ).toBe('Claude took a screenshot of the page')
  })
})

describe('describePixels', () => {
  const pixels = (...p: number[][]) => p.flat()
  test('tells a drawn canvas from an empty or a flat one', () => {
    expect(describePixels(pixels([0, 0, 0, 0], [0, 0, 0, 0]))).toEqual({
      state: 'empty',
    })
    expect(describePixels(pixels([0, 0, 0, 255], [0, 0, 0, 255]))).toEqual({
      state: 'flat',
      colour: 'rgba(0, 0, 0, 1)',
    })
    expect(describePixels(pixels([0, 0, 0, 255], [9, 0, 0, 255]))).toEqual({
      state: 'drawn',
    })
  })
})

describe('encode', () => {
  test('shrinks a picture until it fits', () => {
    const fake = (width: number, height: number) => ({
      width,
      height,
      getContext: () => ({drawImage() {}}),
      // Four characters a pixel, whatever the quality.
      toDataURL() {
        return `data:image/jpeg;base64,${'A'.repeat(
          this.width * this.height * 4,
        )}`
      },
    })
    const spy = jest
      .spyOn(document, 'createElement')
      .mockImplementation((() => fake(0, 0)) as $IntentionalAny)
    const out = encode(fake(600, 400) as $IntentionalAny)
    spy.mockRestore()
    expect(out.image.data.length).toBeLessThanOrEqual(MAX_IMAGE_LENGTH)
    expect(out.width).toBeLessThan(600)
    expect(out.width / out.height).toBeCloseTo(1.5, 1)
  })
})

describe('clonePage', () => {
  const rect = {x: 0, y: 0, left: 0, top: 0, right: 90, bottom: 20}
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts')

  beforeEach(() => {
    jest
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue({...rect, width: 90, height: 20} as DOMRect)
    // Not in jsdom.
    Range.prototype.getClientRects = () => [] as $IntentionalAny
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: new Set(),
    })
  })
  afterEach(() => {
    jest.restoreAllMocks()
    document.body.innerHTML = ''
    if (fonts) Object.defineProperty(document, 'fonts', fonts)
  })

  const draw = async (html: string, opts: Partial<CloneOptions> = {}) => {
    document.body.innerHTML = html
    const page = clonePage({
      region: {x: 0, y: 0, width: 800, height: 600},
      isExcluded: (el) => el.id === 'studio',
      canvasStill: () => undefined,
      fetchDataUrl: async () => undefined,
      ...opts,
    })
    const svg = await page.finish({width: 800, height: 600})
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()
    return {svg, missing: [...page.missing]}
  }

  test('copies text and what was typed, but never a password', async () => {
    document.body.innerHTML = ''
    const {svg} = await draw(
      '<p>Hello &amp; <b>you</b>\u0001</p><input value="typed"><input type="password" value="hunter2">',
    )
    expect(svg).toContain('Hello &amp; ')
    expect(svg).toContain('typed')
    expect(svg).not.toContain('hunter2')
    // The same number of dots, however long it is.
    expect(svg.match(/•+/g)).toEqual(['•'.repeat(8)])
  })

  test("leaves out scripts, handlers and Studio's own elements", async () => {
    const {svg, missing} = await draw(
      '<script>evil()</script><div id="studio">panel</div><svg onload="evil()"><rect width="1" height="1"/></svg>',
    )
    expect(svg).not.toMatch(/evil|panel/)
    expect(svg).toContain('<rect')
    expect(missing).toEqual([])
  })

  test('reports embedded pages, videos and images it cannot read', async () => {
    const {missing} = await draw(
      '<iframe></iframe><video></video><img src="https://x.test/a/pic.png?token=1">',
    )
    expect(missing).toEqual([
      'an embedded page (iframe)',
      'a video (no frame of it could be read)',
      'the image pic.png',
    ])
  })

  test('puts canvas stills and fetched images in place', async () => {
    const {svg, missing} = await draw(
      '<canvas></canvas><img src="https://x.test/pic.png">',
      {
        canvasStill: () => 'data:image/png;base64,CANVAS',
        fetchDataUrl: async () => 'data:image/png;base64,IMAGE',
      },
    )
    expect(svg).toContain('base64,CANVAS')
    expect(svg).toContain('base64,IMAGE')
    expect(missing).toEqual([])
  })

  test('gives up on a page too large to copy, and leaves nothing behind', async () => {
    const before = document.documentElement.children.length
    await expect(draw('<i></i>'.repeat(4001))).rejects.toThrow(
      PageTooLargeError,
    )
    expect(document.documentElement.children).toHaveLength(before)
  })
})
