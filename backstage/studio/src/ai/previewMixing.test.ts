/*
 * @jest-environment jsdom
 */
// The person's own edits while an agent's preview is pending.
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import * as t from '@unseenco/backstage/propTypes'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {previewState} from '@unseenco/backstage/studio/remoteVersions/preview'
import {remoteVersionsConfig} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {
  applyMergeSession,
  mergeSession,
  openMerge,
} from '@unseenco/backstage/studio/remoteVersions/mergeSession'
import {devServerStatus} from '@unseenco/backstage/studio/devServer/devServerClient'
import {resolveDiskChange} from '@unseenco/backstage/studio/devServer/diskChanges'
import {getAiPreviewSession, runToolSync} from './index'

type R = Record<string, $IntentionalAny>

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

function ok(name: string, args?: unknown): R {
  const res = runToolSync(name, args)
  if (!res.ok) throw new Error(JSON.stringify(res.error))
  return res.result as R
}

/** Box.opacity is animated by the person: 0 at 0s (id a), 1 at 1s (id b). */
async function setup() {
  const s = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequence: {
      type: 'PositionalSequence',
      length: 10,
      subUnitsPerUnit: 30,
      tracksByObject: {
        Box: {
          trackIdByPropPath: {[encodePathToProp(['opacity'])]: 'T'},
          trackData: {
            T: {
              type: 'BasicKeyframedTrack',
              keyframes: [kf('a', 0, 0), kf('b', 1, 1)],
            },
          },
        },
      },
    },
  } as $IntentionalAny)
  const {studio, sheet} = s
  const projectId = s.project.address.projectId
  const box = sheet.publicApi.object('Box', {
    opacity: t.number(0.9, {range: [0, 1]}),
    x: t.number(7),
  })
  const object = `${projectId}::Sheet::Box`
  const session = getAiPreviewSession(studio)

  /** What Studio shows, or with `own` what is saved under the preview. */
  const read = (own = false): R => {
    const historic = own
      ? val(studio.atomP.$persistent.historic.innerState)
      : val(studio.atomP.historic)
    return historic.coreByProject[projectId].sheetsById['Sheet' as never] as R
  }
  const seq = (own?: boolean): R => {
    const sheetState = read(own)
    return sheetState.sequencesById?.default ?? sheetState.sequence
  }
  const trackOf = (prop: string, own?: boolean) => {
    const tracks = seq(own).tracksByObject.Box
    const id = tracks?.trackIdByPropPath[encodePathToProp([prop])]
    return id === undefined ? undefined : {id, ...tracks.trackData[id]}
  }
  const keyframes = (prop: string, own?: boolean) =>
    trackOf(prop, own)?.keyframes.map((k: R) => [k.position, k.value])

  const address = {projectId, sheetId: 'Sheet', objectKey: 'Box'} as never as R
  /** Moves keyframes as a drag in the timeline does: preview, then commit. */
  const drag = (prop: string, ids: string[], translate: number) => {
    const {id: trackId} = trackOf(prop)!
    const temp = studio.tempTransaction(({stateEditors}) =>
      stateEditors.coreByProject.historic.sheetsById.sequence.transformKeyframes(
        {
          ...address,
          trackId,
          keyframeIds: ids,
          translate,
          scale: 1,
          origin: 0,
          snappingFunction: (p: number) => p,
        } as never,
      ),
    )
    const during = keyframes(prop)
    temp.commit()
    return during
  }
  const remove = (prop: string, ids: string[]) =>
    studio.transaction(({stateEditors}) =>
      stateEditors.coreByProject.historic.sheetsById.sequence.deleteKeyframes({
        ...address,
        trackId: trackOf(prop)!.id,
        keyframeIds: ids,
      } as never),
    )
  const set = (pointer: $IntentionalAny, value: unknown) =>
    studio.transaction((api) => api.set(pointer, value))
  const animate = (propPath: string, kfs: Array<[number, number]>, more = {}) =>
    ok('animateProp', {
      object,
      propPath,
      keyframes: kfs.map(([time, value]) => ({time, value})),
      ...more,
    })
  return {
    ...s,
    projectId,
    address,
    box,
    object,
    session,
    read,
    seq,
    trackOf,
    keyframes,
    drag,
    remove,
    set,
    animate,
  }
}

function kf(id: string, position: number, value: number) {
  return {
    id,
    position,
    value,
    handles: [0.5, 1, 0.5, 0],
    connectedRight: true,
    type: 'bezier',
  }
}

afterEach(() => {
  previewState.set(undefined)
  getAiPreviewSession(getStudio()).discard()
})

describe('in a variant other than default, while a preview is pending', () => {
  const showMobile = async () => {
    const s = await setup()
    s.sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
    ok('showVariant', {projectId: s.projectId, variant: 'mobile'})
    return s
  }
  const setInMobile = (
    s: Awaited<ReturnType<typeof setup>>,
    prop: string,
    value: number,
  ) =>
    s.studio.transaction(({stateEditors}) =>
      stateEditors.coreByProject.historic.sheetsById.staticOverrides.byObject.setValueOfPrimitiveProp(
        {
          ...s.address,
          pathToProp: [prop],
          value,
          sequenceVariant: 'mobile',
        } as never,
      ),
    )

  test('discard keeps the person’s value for an object the agent added to it', async () => {
    const s = await showMobile()
    s.sheet.publicApi.object('Other', {y: t.number(3)})
    const set = (object: string, propPath: string, value: number) =>
      ok('setStatic', {object, propPath, value})
    set(s.object, 'x', 20)
    set(`${s.projectId}::Sheet::Other`, 'y', 30)
    setInMobile(s, 'x', 12)
    expect(s.box.value.x).toBe(12)
    s.session.discard()
    expect(s.box.value.x).toBe(12)
    expect(s.read().variantObjectOverrides.mobile).toEqual(['Box'])
    s.studio.undo()
    expect(s.box.value.x).toBe(7)
  })

  const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test
  testFull(
    'a value set where the agent cleared the animation becomes a keyframe',
    async () => {
      const s = await showMobile()
      ok('clearAnimation', {object: s.object, propPath: 'opacity', value: 0.4})
      ok('scrub', {projectId: s.projectId, time: 0.5})
      setInMobile(s, 'opacity', 0.6)
      expect(s.box.value.opacity).toBe(0.6)
      s.session.discard()
      const inMobile = ok('getTrack', {object: s.object, propPath: 'opacity'})
      expect(inMobile.keyframes.map((k: R) => [k.time, k.value])).toEqual([
        [0, 0],
        [0.5, 0.6],
        [1, 1],
      ])
      expect(s.keyframes('opacity')).toEqual([
        [0, 0],
        [1, 1],
      ])
    },
  )
})

describeFull('editing while an agent preview is pending', () => {
  test('a dragged keyframe stays where it was dropped, on the same track', async () => {
    const s = await setup()
    s.animate('opacity', [[0.5, 0.2]])
    const during = s.drag('opacity', ['b'], 1)
    expect(during).toEqual([
      [0, 0],
      [0.5, 0.2],
      [2, 1],
    ])
    expect(s.keyframes('opacity')).toEqual(during)
    expect(s.session.hasPending).toBe(true)
  })

  test('discard keeps the person’s edit and drops the agent’s', async () => {
    const s = await setup()
    s.animate('opacity', [[0.5, 0.2]])
    s.drag('opacity', ['b'], 1)
    s.set(s.box.props.x, 12)
    s.session.discard()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [2, 1],
    ])
    expect(s.box.value.x).toBe(12)
  })

  test('both change one keyframe: time from the person, value from the agent', async () => {
    const s = await setup()
    s.animate('opacity', [[1, 0.3]])
    s.drag('opacity', ['b'], 1)
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [2, 0.3],
    ])
    expect(s.keyframes('opacity', true)).toEqual([
      [0, 0],
      [2, 1],
    ])
  })

  test('apply commits both; undo then goes back through each', async () => {
    const s = await setup()
    s.animate('opacity', [[0.5, 0.2]])
    s.drag('opacity', ['b'], 1)
    s.session.commit()
    const applied = [
      [0, 0],
      [0.5, 0.2],
      [2, 1],
    ]
    expect(s.keyframes('opacity')).toEqual(applied)
    s.studio.undo()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [2, 1],
    ])
    s.studio.undo()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [1, 1],
    ])
    s.studio.redo()
    s.studio.redo()
    expect(s.keyframes('opacity')).toEqual(applied)
  })

  test('undo during the preview undoes the person’s last edit only', async () => {
    const s = await setup()
    s.animate('opacity', [[1, 0.3]])
    ok('shiftKeyframes', {
      object: s.object,
      propPath: 'opacity',
      keyframeIds: ['b'],
      by: 1,
    })
    s.drag('opacity', ['b'], 1)
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [3, 0.3],
    ])
    s.studio.undo()
    // Back to where the agent had put it, not to where it was before.
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [2, 0.3],
    ])
    s.studio.redo()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [3, 0.3],
    ])
  })

  test('a keyframe the agent added and the person moved survives a discard', async () => {
    const s = await setup()
    s.animate('x', [
      [0, 1],
      [2, 5],
      [4, 9],
    ])
    const id = s.trackOf('x')!.keyframes[1].id
    s.drag('x', [id], 1)
    s.session.discard()
    expect(s.keyframes('x')).toEqual([[3, 5]])
    expect(s.box.value.x).toBe(5)
    s.studio.undo()
    expect(s.trackOf('x')).toBeUndefined()
    expect(s.box.value.x).toBe(7)
  })

  test('deleting a keyframe the agent added is its own undo step', async () => {
    const s = await setup()
    s.set(s.box.props.x, 12)
    s.animate('opacity', [[0.5, 0.2]])
    const added = s.trackOf('opacity')!.keyframes[1].id
    s.remove('opacity', [added])
    expect(s.keyframes('opacity')).toHaveLength(2)
    s.studio.undo()
    expect(s.keyframes('opacity')).toHaveLength(3)
    expect(s.box.value.x).toBe(12)
    s.studio.redo()
    expect(s.keyframes('opacity')).toHaveLength(2)
    s.session.discard()
    // No step that does nothing is left behind.
    s.studio.undo()
    expect(s.box.value.x).toBe(7)
  })

  test('a value set on a prop whose animation the agent cleared becomes a keyframe', async () => {
    const s = await setup()
    ok('clearAnimation', {object: s.object, propPath: 'opacity', value: 0.4})
    s.sheet.publicApi.sequence.position = 0.5
    s.set(s.box.props.opacity, 0.6)
    expect(s.trackOf('opacity')).toBeUndefined()
    expect(s.box.value.opacity).toBe(0.6)
    s.session.discard()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [0.5, 0.6],
      [1, 1],
    ])
  })

  test('the same, when the value set is the default', async () => {
    const s = await setup()
    ok('clearAnimation', {object: s.object, propPath: 'opacity', value: 0.4})
    s.sheet.publicApi.sequence.position = 0.5
    s.set(s.box.props.opacity, 0.9)
    s.session.discard()
    expect(s.keyframes('opacity')).toContainEqual([0.5, 0.9])
  })

  test('a later agent edit joins without undoing the person’s', async () => {
    const s = await setup()
    s.animate('opacity', [[0.5, 0.2]])
    s.drag('opacity', ['b'], 1)
    s.animate('opacity', [[4, 0.8]])
    const both = [
      [0, 0],
      [0.5, 0.2],
      [2, 1],
      [4, 0.8],
    ]
    expect(s.keyframes('opacity')).toEqual(both)
    s.studio.undo()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [0.5, 0.2],
      [1, 1],
      [4, 0.8],
    ])
    s.studio.redo()
    expect(s.keyframes('opacity')).toEqual(both)
    s.session.discard()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [2, 1],
    ])
  })

  test('a keyframe dragged past the old end stays inside the sequence', async () => {
    const s = await setup()
    s.animate('x', [
      [0, 1],
      [20, 5],
    ])
    expect(s.seq().length).toBe(20)
    s.drag('opacity', ['b'], 14)
    s.session.discard()
    expect(s.seq().length).toBe(15)
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [15, 1],
    ])
  })

  test('undoing past the start of the preview keeps the agent’s edits', async () => {
    const s = await setup()
    s.set(s.box.props.x, 12)
    s.animate('opacity', [[0.5, 0.2]])
    s.studio.undo()
    expect(s.box.value.x).toBe(7)
    expect(s.keyframes('opacity')).toHaveLength(3)
    s.session.discard()
    expect(s.keyframes('opacity')).toHaveLength(2)
  })

  test('replacing the project state puts the preview back on top', async () => {
    const s = await setup()
    s.animate('opacity', [[0.5, 0.2]])
    const loaded = JSON.parse(
      JSON.stringify(
        val(s.studio.atomP.$persistent.historic.innerState).coreByProject[
          s.projectId
        ],
      ),
    )
    loaded.sheetsById.Sheet.staticOverrides.byObject = {Box: {x: 33}}
    s.studio.transaction(
      ({drafts}) => {
        drafts.historic.coreByProject[s.projectId] = loaded
      },
      {beneathPreview: true},
    )
    expect(s.box.value.x).toBe(33)
    expect(s.keyframes('opacity')).toHaveLength(3)
    s.session.discard()
    expect(s.box.value.x).toBe(33)
    expect(s.keyframes('opacity')).toHaveLength(2)
  })

  test('a keyframe put where the agent deleted one takes its place', async () => {
    const s = await setup()
    ok('deleteKeyframes', {
      object: s.object,
      propPath: 'opacity',
      keyframeIds: ['b'],
    })
    s.sheet.publicApi.sequence.position = 1
    s.set(s.box.props.opacity, 0.6)
    s.session.discard()
    // Two can't share a time, and the person's own edit is the later one.
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [1, 0.6],
    ])
    s.studio.undo()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [1, 1],
    ])
  })

  test('a keyframe put elsewhere leaves the one the agent deleted', async () => {
    const s = await setup()
    ok('deleteKeyframes', {
      object: s.object,
      propPath: 'opacity',
      keyframeIds: ['b'],
    })
    s.sheet.publicApi.sequence.position = 2
    s.set(s.box.props.opacity, 0.6)
    s.session.discard()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [1, 1],
      [2, 0.6],
    ])
  })

  test('a track the agent deleted and the person started again keeps both', async () => {
    const s = await setup()
    ok('clearAnimation', {object: s.object, propPath: 'opacity', value: 0.4})
    s.sheet.publicApi.sequence.position = 3
    s.studio.transaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
        {...s.address, pathToProp: ['opacity']} as never,
        t.number(0.9),
      )
    })
    s.set(s.box.props.opacity, 0.7)
    expect(s.keyframes('opacity')).toEqual([[3, 0.7]])
    s.session.discard()
    expect(s.trackOf('opacity')!.id).toBe('T')
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [1, 1],
      [3, 0.7],
    ])
  })

  test('redo during a preview brings back the person’s edit, in both states', async () => {
    const s = await setup()
    s.animate('opacity', [[0.5, 0.2]])
    s.set(s.box.props.x, 12)
    s.drag('opacity', ['b'], 1)
    s.studio.undo()
    s.studio.undo()
    expect(s.box.value.x).toBe(7)
    s.studio.redo()
    expect(s.box.value.x).toBe(12)
    expect(s.keyframes('opacity', true)).toEqual([
      [0, 0],
      [1, 1],
    ])
    s.studio.redo()
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [0.5, 0.2],
      [2, 1],
    ])
    s.session.discard()
    expect(s.box.value.x).toBe(12)
    expect(s.keyframes('opacity')).toEqual([
      [0, 0],
      [2, 1],
    ])
  })

  test('agent edits that change nothing leave no preview', async () => {
    const s = await setup()
    s.set(s.box.props.x, 12)
    const res = ok('setStatic', {object: s.object, propPath: 'x', value: 12})
    expect(res).toMatchObject({changed: false, preview: {pendingEdits: 0}})
    expect(s.session.hasPending).toBe(false)

    // Nor do edits that take each other back.
    ok('setStatic', {object: s.object, propPath: 'x', value: 5})
    ok('setStatic', {object: s.object, propPath: 'x', value: 12})
    expect(s.session.hasPending).toBe(false)
    s.studio.undo()
    expect(s.box.value.x).toBe(7)
  })

  test('one that changes nothing leaves the others pending', async () => {
    const s = await setup()
    s.animate('opacity', [[0.5, 0.2]])
    s.set(s.box.props.x, 12)
    ok('setStatic', {object: s.object, propPath: 'x', value: 12})
    expect(s.session.edits).toHaveLength(1)
    expect(s.keyframes('opacity')).toHaveLength(3)
  })

  describe('merging a version', () => {
    const open = async () => {
      const s = await setup()
      const own = (): R =>
        val(s.studio.atomP.$persistent.historic.innerState).coreByProject[
          s.projectId
        ] as R
      s.set(s.box.props.x, 12)
      const base = JSON.parse(JSON.stringify(own()))
      const theirs = JSON.parse(JSON.stringify(base))
      theirs.sheetsById.Sheet.staticOverrides.byObject.Box.y = 3
      s.animate('opacity', [[0.5, 0.2]])
      const version = {id: 'v', label: 'V', baseState: base, state: theirs}
      remoteVersionsConfig.set({
        provider: {site: 'test', get: async () => version},
      } as never)
      await openMerge({projectId: s.projectId, id: 'v', place: 'remote'})
      return {...s, own}
    }
    afterEach(() => {
      mergeSession.set(undefined)
      remoteVersionsConfig.set(undefined)
    })

    test('writes the person’s state without the agent’s edits', async () => {
      const s = await open()
      await applyMergeSession({save: false})
      expect(mergeSession.get()).toBeUndefined()
      const {Box} = s.own().sheetsById.Sheet.staticOverrides.byObject
      expect(Box).toEqual({x: 12, y: 3})
      expect(s.keyframes('opacity', true)).toHaveLength(2)
      // The preview is still there, and still goes away.
      expect(s.keyframes('opacity')).toHaveLength(3)
      s.session.discard()
      expect(s.keyframes('opacity')).toHaveLength(2)
    })

    test('an agent edit while it is open doesn’t ask to compare again', async () => {
      const s = await open()
      s.animate('opacity', [[0.7, 0.4]])
      await applyMergeSession({save: false})
      expect(mergeSession.get()).toBeUndefined()
    })
  })

  test('loading the file from disk keeps the preview on top, and removable', async () => {
    const s = await setup()
    const onDisk = JSON.parse(
      JSON.stringify(
        val(s.studio.atomP.$persistent.historic.innerState).coreByProject[
          s.projectId
        ],
      ),
    )
    onDisk.sheetsById.Sheet.staticOverrides.byObject = {Box: {x: 33}}
    onDisk.revisionHistory = ['disk']
    s.set(s.box.props.x, 12)
    s.animate('opacity', [[0.5, 0.2]])
    devServerStatus.set({state: 'connected', url: 'http://x'} as never)
    const {fetch} = globalThis
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => onDisk,
    })) as never
    await resolveDiskChange(
      {projectId: s.projectId as never, revision: 'disk'},
      'load',
    )
    globalThis.fetch = fetch
    expect(s.box.value.x).toBe(33)
    expect(s.keyframes('opacity')).toHaveLength(3)
    s.session.discard()
    expect(s.box.value.x).toBe(33)
    expect(s.keyframes('opacity')).toHaveLength(2)
    s.studio.undo()
    expect(s.box.value.x).toBe(12)
  })

  test('agent edits are refused while a saved version is previewed', async () => {
    const s = await setup()
    previewState.set({
      type: 'previewing',
      projectId: s.projectId,
      version: {} as never,
    })
    const res = runToolSync('setStatic', {
      object: s.object,
      propPath: 'x',
      value: 1,
    })
    expect(res).toMatchObject({ok: false, error: {code: 'NOT_AVAILABLE'}})
    expect(s.session.hasPending).toBe(false)
  })
})
