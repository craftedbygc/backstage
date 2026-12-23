/*
 * @jest-environment jsdom
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  clipToSourceTime,
  sequenceClipTimeMap,
  sequenceClipTrim,
  sourceToClipTime,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceClipSource} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import * as t from '@unseenco/backstage/propTypes'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {Ticker, prism, val} from '@unseenco/backstage/dataverse'
import {getObjectResetMenuItems} from '@unseenco/backstage/studio/propEditors/objectResetMenuItems'
import {calculateSequenceEditorTree} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import type {SequenceEditorTree_SequenceClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import {
  getOutlineSelection,
  resolveSequenceEditorSheet,
} from '@unseenco/backstage/studio/selectors'
import {
  closeOpenClip,
  findObjectOfClipUse,
  getOpenClip,
  showClipUse,
  toggleOpenClip,
} from './openClip'
import {
  closeAddClipDialog,
  getAddClipMenuItems,
  getAddClipTick,
  pickAddClipSource,
  toggleAddClipTarget,
} from './addClipRequest'
import {getDrivenPropMenuItems} from './drivenPropMenuItems'
import {linkPlayheads} from './OpenClipPlayheadSync'
import {
  describeClipUses,
  getEditableLeafPaths,
  getClipEffectOnProp,
  getClipProblem,
  getClipsOfObject,
  getClipsPlayingObject,
  getPropClipNote,
  listClipSourceOptions,
} from './clipModel'
import type {SheetsById} from './clipModel'
import {findCutClipSources} from './clipSourceWarnings'
import {
  addClipsAtPlayhead,
  addressOfClip,
  editClip,
  removeClip,
  trimClip,
  withSourceRange,
} from './editClips'

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

type Json = Record<string, $IntentionalAny>
type Keys = Array<[position: number, value: unknown]>

let n = 0
const tracks = (keyframes: Record<string, Keys>, clips: Json = {}): Json => {
  const out: Json = {trackIdByPropPath: {}, trackData: {...clips}}
  for (const [path, keys] of Object.entries(keyframes)) {
    const id = `t${n++}`
    out.trackIdByPropPath[JSON.stringify(path.split('.'))] = id
    out.trackData[id] = {
      type: 'BasicKeyframedTrack',
      keyframes: keys.map(([position, value]) => ({
        id: `k${n++}`,
        position,
        value,
        handles: [1, 1, 0, 0],
        connectedRight: true,
      })),
    }
  }
  return out
}

const sheetState = (
  byVariant: Record<string, Json>,
  extra: Json = {},
): Json => ({
  staticOverrides: {byObject: {}},
  sequencesById: Object.fromEntries(
    Object.entries(byVariant).map(([variant, tracksByObject]) => [
      variant,
      {
        type: 'PositionalSequence',
        length: 10,
        subUnitsPerUnit: 60,
        tracksByObject,
      },
    ]),
  ),
  ...extra,
})

const clip = (extra: Json = {}): Json => ({
  type: 'SequenceClipTrack',
  source: {sheetId: 'Moves', objectKey: 'Orbit'},
  start: 2,
  duration: 4,
  ...extra,
})

const ORBIT = {sheetId: 'Moves', objectKey: 'Orbit'} as SequenceClipSource
const props = {x: 0, y: 0, label: 'none', color: t.rgba()}

async function setup(
  scene: Json = {},
  {moves, variants}: {moves?: Json; variants?: string[]} = {},
) {
  const state = {
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: [],
    sheetsById: {
      Moves: sheetState({
        default: moves ?? {
          Orbit: tracks({
            x: [
              [1, 10],
              [5, 50],
            ],
          }),
          Title: tracks({label: [[0, 'hi']]}),
          Other: tracks({unknown: [[0, 1]]}),
        },
      }),
      Scene: sheetState({default: scene}),
    },
  } as $IntentionalAny as ProjectState_Historic
  const {projectPublic, project, studio} = await setupTestProject(state)
  const sheet = projectPublic.sheet('Scene')
  if (variants) sheet.declareSequenceVariants(variants)
  const cameraPublic = sheet.object('Camera', props)
  const camera = privateAPI(cameraPublic)
  const box = privateAPI(sheet.object('Box', props))
  const sheets = () =>
    studio.atomP &&
    ((studio as $IntentionalAny)._store.getState().historic.coreByProject[
      project.address.projectId
    ].sheetsById as SheetsById)
  const sceneSequence = () =>
    (sheets().Scene as SheetState_Historic).sequencesById!.default!
  const clipsOf = (key: string) =>
    Object.values(
      (sceneSequence().tracksByObject as Json)[key]?.trackData ?? {},
    ).filter((track: $IntentionalAny) => track.type === 'SequenceClipTrack')
  const effectAt = (path: string, position: number) =>
    getClipEffectOnProp(camera, [path], DEFAULT_SEQUENCE_VARIANT, position)
  const theClip = (): SequenceClip =>
    getClipsOfObject(camera, DEFAULT_SEQUENCE_VARIANT)[0]
  return {
    project,
    projectPublic,
    sheet,
    camera,
    cameraPublic,
    box,
    studio,
    sheets,
    sceneSequence,
    clipsOf,
    effectAt,
    theClip,
  }
}

describeFull('adding and editing clips', () => {
  test('a new clip plays its whole source at the same speed, from the playhead', async () => {
    const {sheet, camera, clipsOf} = await setup()
    sheet.sequence.position = 3
    addClipsAtPlayhead([camera], ORBIT)
    expect(clipsOf('Camera')).toEqual([
      {
        type: 'SequenceClipTrack',
        source: ORBIT,
        start: 3,
        duration: 4,
        sourceStart: 1,
        sourceEnd: 5,
      },
    ])
  })

  test('adds to several objects with a stagger, and undoes them together', async () => {
    const {camera, box, studio, clipsOf, sceneSequence} = await setup()
    addClipsAtPlayhead([camera, box], ORBIT, {stagger: 8})
    expect(clipsOf('Camera')).toMatchObject([{start: 0}])
    expect(clipsOf('Box')).toMatchObject([{start: 8}])
    // The sequence grows to fit the last one
    expect(sceneSequence().length).toBe(12)

    studio.undo()
    expect([clipsOf('Camera'), clipsOf('Box')]).toEqual([[], []])
  })

  test('changes a clip and removes optional fields', async () => {
    const {camera, studio, clipsOf, theClip} = await setup({
      Camera: tracks({}, {a: clip({mode: 'add', cycleDuration: 1})}),
    })
    const address = addressOfClip(camera, theClip())
    studio.transaction((api) =>
      editClip(api, address, {start: 5, cycleDuration: undefined}),
    )
    expect(clipsOf('Camera')).toEqual([clip({mode: 'add', start: 5})])
    removeClip(camera, theClip())
    expect(clipsOf('Camera')).toEqual([])
  })

  test('a clip added in a variant is saved there, over the inherited ones', async () => {
    const {camera, studio, sheets} = await setup(
      {Camera: tracks({}, {a: clip()})},
      {variants: ['default', 'mobile']},
    )
    const {setStudioActiveSequenceVariant} =
      await import('@unseenco/backstage/studio/utils/activeSequenceVariant')
    setStudioActiveSequenceVariant(camera.sheet.address, 'mobile')
    addClipsAtPlayhead([camera], ORBIT)
    const saved = sheets().Scene as $IntentionalAny
    expect(
      Object.keys(saved.sequencesById.default.tracksByObject.Camera.trackData),
    ).toEqual(['a'])
    expect(
      Object.values(saved.sequencesById.mobile.tracksByObject.Camera.trackData),
    ).toHaveLength(2)
    // The inherited clip was copied, and the new one is with it
    expect(getClipsOfObject(camera, 'mobile')).toHaveLength(2)
    studio.undo()
    expect(getClipsOfObject(camera, 'mobile').map((c) => c.trackId)).toEqual([
      'a',
    ])
  })
})

describe('trimming', () => {
  const at = {start: 2, duration: 4}
  // 2 source units per second
  const range = {from: 4, to: 12}

  test('cuts either end without changing the speed', () => {
    expect(trimClip(at, range, 'end', 5)).toEqual({
      start: 2,
      duration: 3,
      sourceStart: 4,
      sourceEnd: 10,
    })
    expect(trimClip(at, range, 'start', 3)).toEqual({
      start: 3,
      duration: 3,
      sourceStart: 6,
      sourceEnd: 12,
    })
  })

  test('uncovers the source only as far as its start', () => {
    expect(trimClip(at, range, 'start', -5)).toEqual({
      start: 0,
      duration: 6,
      sourceStart: 0,
      sourceEnd: 12,
    })
  })

  test('never turns a clip inside out', () => {
    expect(trimClip(at, range, 'end', 0).duration).toBeGreaterThan(0)
    expect(trimClip(at, range, 'start', 99).duration).toBeGreaterThan(0)
  })

  test('a new source range keeps the speed and the number of cycles', () => {
    expect(
      withSourceRange({duration: 4, cycleDuration: 2}, range, {from: 4, to: 8}),
    ).toEqual({duration: 2, cycleDuration: 1, sourceStart: 4, sourceEnd: 8})
  })
})

describeFull('ticking objects to add a clip to', () => {
  test('works for the objects of the sheet that can play the source', async () => {
    const {sheet, camera, box} = await setup()
    const other = privateAPI(sheet.object('Label', {text: ''}))
    const ticks = () =>
      [camera, box, other].map((obj) => getAddClipTick(obj)?.checked)
    expect(ticks()).toEqual([undefined, undefined, undefined])

    const [item] = getAddClipMenuItems(camera) as $IntentionalAny[]
    item.callback()
    expect(ticks()).toEqual([true, false, false])
    toggleAddClipTarget(box)
    expect(ticks()).toEqual([true, true, false])
    pickAddClipSource(ORBIT)
    expect(ticks()).toEqual([true, true, undefined])
    toggleAddClipTarget(box)
    expect(ticks()).toEqual([true, false, undefined])

    closeAddClipDialog()
    expect(ticks()).toEqual([undefined, undefined, undefined])
  })
})

describeFull('sources', () => {
  test('offers what the object has props for, itself last', async () => {
    const {camera} = await setup({
      Camera: tracks({y: [[0, 0]]}),
    })
    expect(
      listClipSourceOptions(camera).map((o) => [o.label, o.canAdd, o.isSelf]),
    ).toEqual([
      ['Moves / Orbit', true, false],
      ['Moves / Title', false, false],
      ['Scene / Camera', true, true],
    ])
  })

  test('says why a clip does nothing', async () => {
    const problemOf = async (extra: Json) => {
      const {camera, theClip} = await setup({
        Camera: tracks({}, {a: clip(extra)}),
      })
      return getClipProblem(camera, theClip())
    }
    const from = (objectKey: string) => ({
      source: {sheetId: 'Moves', objectKey},
    })
    expect(await problemOf({})).toBeUndefined()
    expect(await problemOf(from('Gone'))).toMatch('has no keyframes any more')
    expect(await problemOf(from('Other'))).toMatch("doesn't have")
    expect(await problemOf({...from('Title'), mode: 'add'})).toMatch(
      'no numbers',
    )
  })

  test('lists the clips that play an object', async () => {
    const {project} = await setup({
      Camera: tracks({}, {a: clip(), b: clip({start: 7})}),
      Box: tracks({}, {c: clip()}),
    })
    const uses = getClipsPlayingObject(project, ORBIT)
    expect(uses).toHaveLength(3)
    expect(describeClipUses(uses)).toBe('Scene / Camera, Scene / Box')
    expect(
      getClipsPlayingObject(project, {sheetId: 'Moves', objectKey: 'Title'}),
    ).toEqual([])
  })
})

describeFull('what clips do to a prop', () => {
  test('a replace clip drives the prop, and an add clip adds to it', async () => {
    const {camera, effectAt} = await setup({
      Camera: tracks({}, {a: clip()}),
    })
    expect(effectAt('x', 3)).toMatchObject({mode: 'replace'})
    expect(effectAt('y', 3)).toBeUndefined()
    expect(
      getPropClipNote(camera, ['x'], DEFAULT_SEQUENCE_VARIANT)?.label,
    ).toBe('Driven by clip: Moves / Orbit')
  })

  test('own keyframes take over outside a replace clip', async () => {
    const {effectAt} = await setup({
      Camera: tracks({x: [[0, 1]]}, {a: clip()}),
    })
    expect(effectAt('x', 1)).toBeUndefined()
    expect(effectAt('x', 3)).toMatchObject({mode: 'replace'})
    expect(effectAt('x', 8)).toBeUndefined()
  })

  test('an add clip counts from its start on', async () => {
    const {effectAt} = await setup({
      Camera: tracks({}, {a: clip({mode: 'add', sourceStart: 1})}),
    })
    expect(effectAt('x', 1)).toBeUndefined()
    expect(effectAt('x', 4)).toMatchObject({mode: 'add', amount: 20})
    expect(effectAt('x', 9)).toMatchObject({mode: 'add', amount: 40})
  })

  test.each([
    ['a static value', {}],
    ['keyframes', {x: [[0, 5]] as Keys}],
  ])(
    'setting a prop over %s and an add clip shows what was set',
    async (_, own) => {
      const {sheet, camera, cameraPublic, studio} = await setup({
        Camera: tracks(own, {a: clip({mode: 'add', sourceStart: 1})}),
      })
      sheet.sequence.position = 4
      studio.transaction(({set}) =>
        set(camera.propsP.x as $IntentionalAny, 100),
      )
      expect(cameraPublic.value.x).toBe(100)
      sheet.sequence.position = 6
      expect(cameraPublic.value.x).toBe(120)
    },
  )
})

describeFull('a prop that a clip drives', () => {
  const x = ({camera}: {camera: SheetObject}) =>
    camera.propsP.x as $IntentionalAny

  test('keeps what is saved for it, and leaves nothing to undo', async () => {
    const page = await setup({Camera: tracks({}, {a: clip()})})
    const {camera, cameraPublic, studio, sheets} = page
    const before = sheets()
    studio.transaction(({set}) => set(x(page), 100))
    const scrub = studio.scrub()
    scrub.capture(({set}) => set(x(page), 200))
    scrub.commit()
    expect(cameraPublic.value.x).toBe(10)
    expect(sheets()).toEqual(before)

    // Its other props can still be set, also together with it
    studio.transaction(({set}) =>
      set(camera.propsP as $IntentionalAny, {...cameraPublic.value, y: 7}),
    )
    expect(cameraPublic.value).toMatchObject({x: 10, y: 7})
  })

  test('is left out of what the menus and marks change', async () => {
    const page = await setup({
      Camera: tracks({x: [[3, 1]], y: [[3, 1]]}, {a: clip()}),
    })
    const {camera, sheet, sceneSequence} = page
    const editable = () =>
      getEditableLeafPaths(
        camera,
        val(camera.template.configPointer),
        [],
        DEFAULT_SEQUENCE_VARIANT,
      ).map(([key]) => key)
    sheet.sequence.position = 8
    expect(editable()).toContain('x')
    sheet.sequence.position = 3
    expect(editable()).toContain('y')
    expect(editable()).not.toContain('x')

    prism(() => getObjectResetMenuItems(camera, DEFAULT_SEQUENCE_VARIANT))
      .getValue()
      .find((item) => item.label === 'Reset all to default')!.callback!(
      {} as $IntentionalAny,
    )
    expect(
      Object.keys(
        (sceneSequence().tracksByObject as Json).Camera.trackIdByPropPath,
      ),
    ).toEqual(['["x"]'])
  })

  test('has its own keyframes locked during the clip only', async () => {
    const page = await setup({Camera: tracks({x: [[3, 1]]}, {a: clip()})})
    const {sheet, studio, sceneSequence} = page
    const ownKeyframes = () =>
      (
        Object.values(
          (sceneSequence().tracksByObject as Json).Camera.trackData,
        ) as $IntentionalAny[]
      ).find((track) => track.keyframes).keyframes.length
    sheet.sequence.position = 3
    studio.transaction(({unset}) => unset(x(page)))
    expect(ownKeyframes()).toBe(1)
    sheet.sequence.position = 8
    studio.transaction(({set}) => set(x(page), 5))
    expect(ownKeyframes()).toBe(2)
  })
})

describeFull('a clip with its source unfolded', () => {
  const unfold = async (extra: Json = {}, objects: Json = {}) => {
    const page = await setup({
      Camera: tracks({}, {a: clip({sourceStart: 1, sourceEnd: 5, ...extra})}),
      ...objects,
    })
    const moves = page.projectPublic.sheet('Moves')
    const orbit = privateAPI(moves.object('Orbit', props))
    toggleOpenClip(page.camera, page.theClip())
    const select = (objects: SheetObject[]) =>
      page.studio.transaction(({stateEditors}) =>
        stateEditors.studio.historic.panels.outline.selection.set(objects),
      )
    const shownSheet = () =>
      prism(() => resolveSequenceEditorSheet()?.address.sheetId).getValue()
    return {...page, moves, orbit, select, shownSheet}
  }
  afterEach(() => closeOpenClip())

  const clipRow = ({camera, studio}: {camera: SheetObject; studio: Studio}) => {
    const tree = prism(() =>
      calculateSequenceEditorTree(camera.sheet, studio),
    ).getValue()
    const row = tree.children[0] as $IntentionalAny
    return {tree, row: row.children[0] as SequenceEditorTree_SequenceClip}
  }

  test('has the rows of the source under it, until it is folded', async () => {
    const page = await unfold()
    const {row, tree} = clipRow(page)
    expect(row).toMatchObject({
      canUnfold: true,
      isCollapsed: false,
      children: [{type: 'primitiveProp', pathToProp: ['x']}],
    })
    expect(row.children[0].sheetObject === page.orbit).toBe(true)
    expect(row.heightIncludingChildren).toBe(2 * row.nodeHeight)
    expect(tree.heightIncludingChildren).toBe(3 * row.nodeHeight)

    toggleOpenClip(page.camera, page.theClip())
    expect(clipRow(page).row).toMatchObject({isCollapsed: true, children: []})
  })

  test('cannot unfold a source that is not on the page', async () => {
    const page = await setup({Camera: tracks({}, {a: clip()})})
    expect(clipRow(page).row.canUnfold).toBe(false)
    toggleOpenClip(page.camera, page.theClip())
    expect(getOpenClip()).toBeUndefined()
  })

  test('a prop it drives leads to the source', async () => {
    const {camera, sheet, shownSheet} = await unfold()
    const items = (key: string) =>
      prism(() =>
        getDrivenPropMenuItems(
          camera,
          val(camera.template.configPointer).props[key],
          [key],
          DEFAULT_SEQUENCE_VARIANT,
        ),
      ).getValue()
    sheet.sequence.position = 3
    expect(items('y')).toEqual([])
    expect(items('x').map((item) => item.label)).toEqual([
      'Driven by clip: Moves / Orbit',
      'Open source',
    ])
    items('x')[1].callback!({} as $IntentionalAny)
    expect(shownSheet()).toBe('Moves')
    expect(prism(getOutlineSelection).getValue()).toHaveLength(1)
  })

  test('its source is edited without leaving the sheet of the clip', async () => {
    const {camera, orbit, box, select, shownSheet} = await unfold()
    select([camera])
    expect(shownSheet()).toBe('Scene')
    select([orbit])
    expect(shownSheet()).toBe('Scene')
    select([orbit, box])
    expect(shownSheet()).toBe('Scene')
    closeOpenClip()
    select([orbit])
    expect(shownSheet()).toBe('Moves')
  })

  test('keeps the playheads of the clip and its source together', async () => {
    // Twice as fast as the source
    const {sheet, moves, camera, orbit} = await unfold({duration: 2})
    const ticker = new Ticker()
    sheet.sequence.position = 3
    const unlink = linkPlayheads(
      camera.sheet.getSequence(),
      orbit.sheet.getSequence(),
      ticker,
    )
    expect(moves.sequence.position).toBe(3)
    sheet.sequence.position = 4
    ticker.tick()
    expect(moves.sequence.position).toBe(5)
    // Jumping to a keyframe of the source
    moves.sequence.position = 1
    ticker.tick()
    ticker.tick()
    expect(sheet.sequence.position).toBe(2)
    expect(moves.sequence.position).toBe(1)

    unlink()
    sheet.sequence.position = 4
    ticker.tick()
    expect(moves.sequence.position).toBe(1)
  })

  test('jumping to the end of a cycle stays in it', async () => {
    const {sheet, moves, camera, orbit} = await unfold({
      duration: 6,
      cycleDuration: 2,
    })
    const ticker = new Ticker()
    sheet.sequence.position = 5
    const unlink = linkPlayheads(
      camera.sheet.getSequence(),
      orbit.sheet.getSequence(),
      ticker,
    )
    expect(moves.sequence.position).toBe(3)
    moves.sequence.position = 5
    ticker.tick()
    ticker.tick()
    expect(moves.sequence.position).toBe(5)
    expect(sheet.sequence.position).toBeCloseTo(6, 3)
    unlink()
  })

  test('goes from the source to a clip that plays it', async () => {
    const {project, sheet, camera, orbit, theClip, select, shownSheet} =
      await unfold({start: 6})
    toggleOpenClip(camera, theClip())
    select([orbit])
    expect(shownSheet()).toBe('Moves')
    orbit.sheet.getSequence().position = 2

    const [use] = getClipsPlayingObject(project, ORBIT)
    showClipUse(findObjectOfClipUse(orbit, use)!, use)
    expect(shownSheet()).toBe('Scene')
    expect(getOpenClip()?.host === camera).toBe(true)
    // The playhead was before the clip: now it is where the source's was
    expect(sheet.sequence.position).toBe(7)
  })

  test('snaps between the time of the clip and that of its source', () => {
    document.body.innerHTML = `
      <i id="marker" data-pos="3"></i>
      <ul data-clip-time="2 4"><i id="key" data-pos="8"></i><i id="dragged"></i></ul>`
    const el = (id: string) => document.getElementById(id)!
    const snap = (over: string, dragged?: string) => {
      document.elementFromPoint = () => el(over)
      return DopeSnap.checkIfMouseEventSnapToPos(new MouseEvent('mousemove'), {
        ignore: dragged ? el(dragged) : null,
      })
    }
    expect(snap('key')).toBe(4)
    expect(snap('key', 'marker')).toBe(4)
    expect(snap('key', 'dragged')).toBe(8)
    expect(snap('marker', 'dragged')).toBe(4)
    expect(snap('marker')).toBe(3)
  })
})

describe('the time in a clip', () => {
  const at = {start: 2, duration: 4}
  const range = {from: 4, to: 12}

  test('maps to that of its source, in the cycle under the playhead', () => {
    const map = sequenceClipTimeMap(at, range, 0)
    expect(map.speed).toBe(2)
    expect(clipToSourceTime(map, 3)).toBe(6)
    expect(sourceToClipTime(map, 12)).toBe(6)

    const looping = {start: 2, duration: 5, cycleDuration: 2}
    const cycleStart = (position: number) =>
      sourceToClipTime(sequenceClipTimeMap(looping, range, position), 4)
    expect([0, 3, 4, 6.5, 7, 99].map(cycleStart)).toEqual([2, 2, 4, 6, 6, 6])
  })

  test('says how much is trimmed off', () => {
    const trim = (from: number, to: number) =>
      sequenceClipTrim(at, range, {from, to})
    expect(trim(4, 12)).toEqual({before: 0, after: 0})
    expect(trim(2, 13)).toEqual({before: 1, after: 0.5})
    expect(trim(6, 10)).toEqual({before: 0, after: 0})
  })
})

describeFull('cutting a source that clips play', () => {
  const states = (source: Json, clips: Json): SheetsById =>
    ({
      Moves: sheetState({default: source}),
      Scene: sheetState({default: {Camera: tracks({}, clips)}}),
    }) as $IntentionalAny
  const long = {
    x: [
      [0, 0],
      [4, 1],
      [8, 0],
    ] as Keys,
  }
  const short = {
    x: [
      [0, 0],
      [4, 1],
    ] as Keys,
  }

  const cut = (before: Json, after: Json, clips: Json = {a: clip()}) =>
    findCutClipSources(states(before, clips), states(after, clips)).map(
      ({label, kind, uses}) => [label, kind, uses.length],
    )

  test('says when a source is gone, or lost keyframes a clip plays', () => {
    const Orbit = tracks(long)
    expect(cut({Orbit}, {})).toEqual([['Moves / Orbit', 'gone', 1]])
    expect(cut({Orbit}, {Orbit: tracks(short)})).toEqual([
      ['Moves / Orbit', 'cut', 1],
    ])
    expect(cut({Orbit: tracks({...long, y: [[0, 1]]})}, {Orbit})).toEqual([
      ['Moves / Orbit', 'cut', 1],
    ])
  })

  test('says nothing about parts no clip plays, or about additions', () => {
    const trimmed = {a: clip({sourceStart: 0, sourceEnd: 3})}
    expect(cut({Orbit: tracks(long)}, {Orbit: tracks(short)}, trimmed)).toEqual(
      [],
    )
    expect(cut({Orbit: tracks(short)}, {Orbit: tracks(long)})).toEqual([])
    expect(cut({Orbit: tracks(long)}, {}, {})).toEqual([])
  })
})

describeFull('rows in the sequencer', () => {
  test('an object lists its clips after its props', async () => {
    const {camera, studio} = await setup({
      Camera: tracks({x: [[0, 1]]}, {a: clip({start: 6}), b: clip()}),
    })
    const tree = prism(() =>
      calculateSequenceEditorTree(camera.sheet, studio),
    ).getValue()
    const rows: string[] = []
    const visit = (leaf: $IntentionalAny) => {
      rows.push(leaf.type === 'sequenceClip' ? leaf.clip.trackId : leaf.type)
      leaf.children?.forEach(visit)
    }
    tree.children.forEach(visit)
    expect(rows).toEqual(['sheetObject', 'primitiveProp', 'b', 'a'])
  })
})
