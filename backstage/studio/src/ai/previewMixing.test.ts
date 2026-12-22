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
