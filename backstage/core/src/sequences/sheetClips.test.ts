/*
 * @jest-environment jsdom
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import type {ISheet} from '@unseenco/backstage'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {WHOLE_SHEET_KEY} from '@unseenco/backstage-shared/utils/wholeSheet'
import {
  doesSheetContain,
  listParentSheetIds,
  readSheetClips,
} from '@unseenco/backstage-shared/sequence/sheetClips'
import {subscribeGsapClipSyncAtPlayhead} from '@unseenco/backstage-shared/gsap/subscribeGsapClipSyncAtPlayhead'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {Ticker, pointerToPrism, prism, val} from '@unseenco/backstage/dataverse'

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

type Json = Record<string, $IntentionalAny>

const clip = (sheetId: string, extra: Json = {}): Json => ({
  type: 'SequenceClipTrack',
  source: {sheetId, objectKey: WHOLE_SHEET_KEY},
  start: 2,
  duration: 4,
  ...extra,
})

const sequence = (clips: Json[], length = 20, tracksByObject: Json = {}) => ({
  type: 'PositionalSequence',
  length,
  subUnitsPerUnit: 60,
  tracksByObject: {
    ...tracksByObject,
    ...(clips.length > 0 && {
      [WHOLE_SHEET_KEY]: {
        trackIdByPropPath: {},
        trackData: Object.fromEntries(clips.map((c, i) => [`clip${i}`, c])),
      },
    }),
  },
})

const sheetState = (byVariant: Json, extra: Json = {}): Json => ({
  staticOverrides: {byObject: {}},
  sequencesById: byVariant,
  ...extra,
})

/** x goes from 0 to 40 in 4 seconds. */
const moving: Json = {
  Box: {
    trackIdByPropPath: {'["x"]': 'x'},
    trackData: {
      x: {
        type: 'BasicKeyframedTrack',
        keyframes: [
          [0, 0],
          [4, 40],
        ].map(([position, value], i) => ({
          id: `k${i}`,
          position,
          value,
          handles: [1, 1, 0, 0],
          connectedRight: true,
        })),
      },
    },
  },
}

async function setup(sheetsById: Json) {
  const {projectPublic, project} = await setupTestProject({
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: [],
    sheetsById: {
      Background: sheetState({default: sequence([], 4, moving)}),
      ...sheetsById,
    },
  } as $IntentionalAny as ProjectState_Historic)
  const background = projectPublic.sheet('Background')
  const box = background.object('Box', {x: 0})
  // Hot, as it is when the page listens to it
  const values = prism(() => val(privateAPI(box).getValues().getValue()))
  const stop = values.onStale(() => {})
  const x = () => Math.round((values.getValue() as Json).x * 1000) / 1000
  const xAt = (sheet: ISheet, ...positions: number[]) =>
    positions.map((p) => {
      sheet.sequence.position = p
      return x()
    })
  return {project, projectPublic, background, x, xAt, stop}
}

const parent = (...clips: Json[]) => sheetState({default: sequence(clips)})

beforeEach(() => void jest.spyOn(performance, 'now').mockReturnValue(0))
afterEach(() => jest.restoreAllMocks())

describeFull('sheet clips: timing', () => {
  test('the parent places the playhead, and its clip holds its end', async () => {
    const {projectPublic, background, xAt} = await setup({
      Page: parent(clip('Background')),
    })
    const page = projectPublic.sheet('Page')
    expect(xAt(page, 0, 1.9, 2, 3, 6, 10)).toEqual([0, 0, 0, 10, 40, 40])
    expect(xAt(page, 3, 1)).toEqual([10, 0])
    page.sequence.position = 4
    expect(background.sequence.position).toBe(2)
    expect(val(background.sequence.pointer.position)).toBe(2)
  })

  test('trim, speed and loop are those of object clips', async () => {
    const {projectPublic, xAt} = await setup({
      Trimmed: parent(
        clip('Background', {sourceStart: 1, sourceEnd: 3, duration: 1}),
      ),
      Slow: parent(clip('Background', {duration: 8})),
      Loop: parent(clip('Background', {duration: 6, cycleDuration: 2})),
    })
    expect(xAt(projectPublic.sheet('Trimmed'), 2, 2.5, 3, 9)).toEqual([
      10, 20, 30, 30,
    ])
    expect(xAt(projectPublic.sheet('Slow'), 2, 4, 6, 10)).toEqual([
      0, 10, 20, 40,
    ])
    expect(xAt(projectPublic.sheet('Loop'), 2, 3, 4, 5, 8)).toEqual([
      0, 20, 0, 20, 40,
    ])
  })

  test('in a gap the last clip holds, and the later of two that overlap wins', () => {
    const clips = [
      {clip: clip('B', {start: 1, duration: 2, sourceEnd: 2})},
      {clip: clip('B', {start: 5, duration: 4, sourceStart: 1, sourceEnd: 3})},
      {clip: clip('B', {start: 6, duration: 1, sourceEnd: 1})},
    ] as $IntentionalAny
    const at = (...ps: number[]) => ps.map((p) => readSheetClips(clips, p, 4))
    expect(at(0, 1, 3, 4, 5, 6, 6.5, 8, 10)).toEqual([
      undefined,
      0,
      2,
      2,
      1,
      0,
      0.5,
      2.5,
      3,
    ])
  })

  test('a child that got shorter holds its last frame', () => {
    const clips = [{clip: clip('B', {sourceEnd: 4})}] as $IntentionalAny
    expect(readSheetClips(clips, 6, 3)).toBe(3)
    // Without a saved end, the clip is as long as the sheet
    const whole = [{clip: clip('B')}] as $IntentionalAny
    expect(readSheetClips(whole, 4, 3)).toBe(1.5)
  })

  test('a page-mode parent, in percent', async () => {
    const {projectPublic, xAt} = await setup({
      Page: parent(clip('Background', {start: 25, duration: 50})),
    })
    const page = projectPublic.sheet('Page', {
      sequenceMode: 'page',
    } as $IntentionalAny)
    expect(xAt(page, 25, 50, 100)).toEqual([0, 20, 40])
  })

  test('playing the parent moves the child, and tells its listeners', async () => {
    const {projectPublic, background} = await setup({
      Page: parent(clip('Background', {start: 0})),
    })
    const ticker = new Ticker()
    const seen: number[] = []
    const stop = pointerToPrism(background.sequence.pointer.position).onChange(
      ticker,
      (p) => seen.push(Math.round(p * 1000) / 1000),
    )
    const page = privateAPI(projectPublic.sheet('Page')).getSequence()
    void page.play({}, ticker)
    for (const time of [1000, 2500, 5000]) ticker.tick(time)
    ticker.tick(5000)
    expect(seen).toEqual([0, 1, 2.5, 4])
    expect(val(background.sequence.pointer.playing)).toBe(false)
    stop()
    page.pause()
  })

  test('GSAP and Anime.js clips on the child follow', async () => {
    const {projectPublic, background} = await setup({
      Page: parent(clip('Background')),
    })
    const animation = {progress: jest.fn()}
    ;(
      globalThis as $IntentionalAny
    ).__unseenco_backstage_gsap_animationRegistry_v1__ = {
      bySheetAddress: new Map([
        ['key', new Map([['spin', {id: 'spin', label: 'spin', animation}]])],
      ]),
    }
    const stop = subscribeGsapClipSyncAtPlayhead({
      pointer: background.sequence.pointer,
      getGsapClipTimings: () => [
        {
          sheetObjectAddressKey: 'key',
          gsapAnimationId: 'spin',
          start: 0,
          duration: 4,
        },
      ],
    })
    projectPublic.sheet('Page').sequence.position = 5
    expect(animation.progress.mock.lastCall[0]).toBe(0.75)
    stop()
  })

  test('sheets nest', async () => {
    const {projectPublic, xAt} = await setup({
      Middle: parent(clip('Background', {start: 1})),
      Page: parent(clip('Middle', {start: 10, duration: 5, sourceEnd: 5})),
    })
    projectPublic.sheet('Middle')
    expect(xAt(projectPublic.sheet('Page'), 11, 12, 15)).toEqual([0, 10, 40])
  })
})

describeFull('sheet clips: which sequence moves the child', () => {
  const pages = {
    Home: parent(clip('Background')),
    About: parent(clip('Background', {start: 1, sourceStart: 2, duration: 2})),
  }

  test('the one set in motion last, the child itself included', async () => {
    const {projectPublic, background, x} = await setup(pages)
    const home = projectPublic.sheet('Home')
    const about = projectPublic.sheet('About')
    home.sequence.position = 3
    expect(x()).toBe(10)
    about.sequence.position = 2
    expect(x()).toBe(30)
    background.sequence.position = 0.5
    expect(x()).toBe(5)
    home.sequence.position = 3
    expect(x()).toBe(10)
    // Even to where it already is
    about.sequence.position = 2
    expect(x()).toBe(30)
  })

  test('a parent leaves the child alone until its first clip', async () => {
    const {projectPublic, x} = await setup(pages)
    const home = projectPublic.sheet('Home')
    const about = projectPublic.sheet('About')
    home.sequence.position = 3
    about.sequence.position = 0.5
    expect(x()).toBe(10)
    about.sequence.position = 1
    expect(x()).toBe(20)
  })

  test('the child plays on from where a parent had it', async () => {
    const {projectPublic, background, x} = await setup(pages)
    projectPublic.sheet('Home').sequence.position = 4
    const ticker = new Ticker()
    void privateAPI(background).getSequence().play({}, ticker)
    ticker.tick(1000)
    expect(x()).toBe(30)
    background.sequence.pause()
  })

  test('before anything has moved, a clip at the start applies', async () => {
    const {projectPublic, x} = await setup({
      Page: parent(clip('Background', {start: 0, sourceStart: 1})),
    })
    expect(x()).toBe(0)
    projectPublic.sheet('Page')
    expect(x()).toBe(10)
  })

  test('unloading a parent leaves the child where it was', async () => {
    const {projectPublic, x} = await setup(pages)
    const home = projectPublic.sheet('Home')
    home.sequence.position = 3
    home.unload()
    expect(x()).toBe(10)
  })

  test('the instance with the same name, or the default one', async () => {
    const {projectPublic, background} = await setup(pages)
    const second = projectPublic.sheet('Background', 'second')
    projectPublic.sheet('Home', 'second').sequence.position = 3
    expect(second.sequence.position).toBe(1)
    expect(background.sequence.position).toBe(0)
    projectPublic.sheet('Home', 'third').sequence.position = 4
    expect(background.sequence.position).toBe(2)
    expect(second.sequence.position).toBe(1)
  })

  test('a child made later follows at once', async () => {
    const {projectPublic} = await setup({
      Later: sheetState({default: sequence([], 4)}),
      Page: parent(clip('Later')),
    })
    projectPublic.sheet('Page').sequence.position = 3
    expect(projectPublic.sheet('Later').sequence.position).toBe(1)
  })
})

describeFull('sheet clips: variants', () => {
  test('the variants of the parent have their own clips, or the default ones', async () => {
    const {projectPublic, x} = await setup({
      Page: sheetState(
        {
          default: sequence([clip('Background')]),
          mobile: sequence([clip('Background', {start: 0, duration: 2})]),
          tablet: sequence([]),
        },
        {variantObjectOverrides: {mobile: [WHOLE_SHEET_KEY]}},
      ),
    })
    const page = projectPublic.sheet('Page')
    page.declareSequenceVariants(['default', 'mobile', 'tablet'])
    const at = (variant: string, position: number) => {
      page.setActiveSequenceVariant(variant)
      privateAPI(page).getSequence(variant).position = position
      return x()
    }
    expect(at('default', 3)).toBe(10)
    expect(at('mobile', 1)).toBe(20)
    expect(at('tablet', 3)).toBe(10)
  })

  test('the child shows its own variant, and holds the end of a shorter one', async () => {
    const {projectPublic} = await setup({
      Child: sheetState({
        default: sequence([], 4),
        mobile: sequence([], 1.5),
      }),
      Page: parent(clip('Child', {sourceEnd: 4})),
    })
    const child = projectPublic.sheet('Child')
    child.declareSequenceVariants(['default', 'mobile'])
    projectPublic.sheet('Page').sequence.position = 5
    const positionIn = (variant: string) =>
      privateAPI(child).getSequence(variant).position
    expect(positionIn('default')).toBe(3)
    expect(positionIn('mobile')).toBe(1.5)
  })
})

describeFull('sheet clips: loops', () => {
  const sheets: Json = {
    A: parent(clip('B')),
    B: sheetState({mobile: sequence([clip('C')])}),
    C: parent(),
    Self: parent(clip('Self')),
  }

  test('finds what a sheet contains, through others and in any variant', () => {
    expect(doesSheetContain(sheets, 'A', 'C')).toBe(true)
    expect(doesSheetContain(sheets, 'C', 'A')).toBe(false)
    expect(doesSheetContain(sheets, 'A', 'A')).toBe(true)
    expect(listParentSheetIds(sheets, 'B')).toEqual(['A'])
    expect(listParentSheetIds(sheets, 'Self')).toEqual([])
  })

  test('clips in a loop do nothing, and the others still play', async () => {
    const {projectPublic, xAt} = await setup({
      A: parent(clip('B')),
      B: parent(clip('A', {start: 0}), clip('Background', {start: 0})),
      Self: parent(clip('Self')),
    })
    const [a, b, self] = ['A', 'B', 'Self'].map((id) => projectPublic.sheet(id))
    a.sequence.position = 3
    expect(b.sequence.position).toBe(0)
    self.sequence.position = 3
    expect(self.sequence.position).toBe(3)
    expect(xAt(b, 1, 3)).toEqual([10, 30])
  })
})
