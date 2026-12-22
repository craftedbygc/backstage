/*
 * @jest-environment jsdom
 */
// Which unsaved changes count as an agent's.
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import * as t from '@unseenco/backstage/propTypes'
import {val} from '@unseenco/backstage/dataverse'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {
  listPendingUnsavedChanges,
  revertUnsavedChanges,
} from '@unseenco/backstage/studio/remoteVersions/unsavedChangesDialog'
import {
  mergePersistentState,
  splitPersistentState,
} from '@unseenco/backstage/studio/StudioStore/splitPersistentState'
import {agentEditLookup} from '@unseenco/backstage/studio/store/agentEdits'
import {getAiPreviewSession, runToolSync} from './index'

const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

/** Saved: Box.x is 1. Box.y and Box.z are at their defaults. */
async function setup() {
  const s = await setupTestSheet({
    staticOverrides: {byObject: {Box: {x: 1}}},
  } as $IntentionalAny)
  const {studio} = s
  const projectId = s.project.address.projectId
  const box = s.sheet.publicApi.object('Box', {
    x: t.number(0),
    y: t.number(0),
    z: t.number(0),
  })
  const object = `${projectId}::Sheet::Box`
  const session = getAiPreviewSession(studio)
  const call = (name: string, args: object) => {
    const res = runToolSync(name, {object, ...args})
    if (!res.ok) throw new Error(JSON.stringify(res.error))
  }
  return {
    ...s,
    projectId,
    session,
    agentSets: (propPath: string, value: number) =>
      call('setStatic', {propPath, value}),
    agentAnimates: (propPath: string) =>
      call('animateProp', {
        propPath,
        keyframes: [
          {time: 0, value: 0},
          {time: 1, value: 5},
        ],
      }),
    call,
    set: (prop: 'x' | 'y' | 'z', value: number) =>
      studio.transaction((api) => api.set(box.props[prop], value)),
    /** Box's unsaved props, the agent's with a star. */
    marks: () =>
      listPendingUnsavedChanges()
        .filter((c) => c.projectId === projectId && c.objectKey === 'Box')
        .map((c) => c.path + (c.byAgent ? '*' : ''))
        .join(' '),
  }
}

test('an agent edit is marked in the preview and after Apply', async () => {
  const {agentSets, set, session, marks} = await setup()
  set('y', 3)
  agentSets('x', 2)
  expect(marks()).toBe('x* y')
  session.commit()
  expect(marks()).toBe('x* y')
})

test('Discard drops the marks, with the edits', async () => {
  const {agentSets, set, session, marks, studio, projectId} = await setup()
  agentSets('x', 2)
  set('y', 3)
  session.discard()
  expect(marks()).toBe('y')
  // Earlier tests' projects keep theirs: they share one Studio.
  const {agentEdits = {}} = val(studio.atomP.historic)
  expect(
    Object.values(agentEdits).filter((m) => m.projectId === projectId),
  ).toEqual([])
})

test('a hand edit takes over, during a preview and after it', async () => {
  const {agentSets, set, session, marks} = await setup()
  agentSets('x', 2)
  agentSets('y', 2)
  agentSets('z', 2)
  set('x', 3)
  expect(marks()).toBe('x y* z*')
  session.commit()
  expect(marks()).toBe('x y* z*')
  set('y', 3)
  expect(marks()).toBe('x y z*')
  // Typing the agent's value back in is still the person's edit.
  set('y', 2)
  expect(marks()).toBe('x y z*')
})

test('a drag shows at once, and its mark comes back if it is cancelled', async () => {
  const {agentSets, session, marks, studio, sheet} = await setup()
  agentSets('x', 2)
  session.commit()
  const box = sheet.publicApi.object('Box', {x: t.number(0)}, {
    reconfigure: true,
  } as $IntentionalAny)
  const drag = studio.tempTransaction((api) => api.set(box.props.x, 9))
  expect(marks()).toBe('x')
  drag.discard()
  expect(marks()).toBe('x*')
})

test('undo and redo take the marks along', async () => {
  const {agentSets, set, session, marks, studio} = await setup()
  agentSets('x', 2)
  session.commit()
  set('x', 3)
  studio.undo()
  expect(marks()).toBe('x*')
  studio.undo()
  expect(marks()).toBe('')
  studio.redo()
  expect(marks()).toBe('x*')
  studio.redo()
  expect(marks()).toBe('x')
})

test('undoing past Apply while a new preview is pending', async () => {
  const {agentSets, session, marks, studio} = await setup()
  agentSets('x', 2)
  session.commit()
  agentSets('y', 2)
  studio.undo()
  expect(marks()).toBe('y*')
  studio.redo()
  expect(marks()).toBe('x* y*')
})

test('reverting drops the mark, and undoing the revert brings it back', async () => {
  const {agentSets, set, session, marks, studio} = await setup()
  agentSets('x', 2)
  session.commit()
  revertUnsavedChanges(listPendingUnsavedChanges())
  expect(marks()).toBe('')
  set('x', 4)
  expect(marks()).toBe('x')
  studio.undo()
  studio.undo()
  expect(marks()).toBe('x*')
})

test('an agent putting back what the person had leaves it theirs', async () => {
  const {agentSets, set, session, marks} = await setup()
  set('x', 3)
  agentSets('y', 2)
  agentSets('x', 5)
  expect(marks()).toBe('x* y*')
  agentSets('x', 3)
  expect(marks()).toBe('x y*')
  // Nothing is left of the preview, so it ends.
  agentSets('y', 0)
  session.discard()
  expect(marks()).toBe('x')
})

test('marks survive a reload and stay out of saved files', async () => {
  const {agentSets, session, studio, projectId} = await setup()
  agentSets('x', 2)
  session.commit()
  const {studio: own, project} = splitPersistentState(
    val(studio.atomP.$persistent) as $IntentionalAny,
  )
  const loaded = mergePersistentState(
    JSON.parse(JSON.stringify(own)),
    JSON.parse(JSON.stringify(project)),
  )!
  const change = {projectId, sheetId: 'Sheet', objectKey: 'Box', path: 'x'}
  expect(agentEditLookup(loaded.historic.innerState)(change)).toBe(true)
  expect(JSON.stringify(studio.createContentOfSaveFile(projectId))).not.toMatch(
    /agentEdits/,
  )
})

testFull('keyframes: one hand edit makes the whole track theirs', async () => {
  const {agentAnimates, call, session, marks, studio, projectId} = await setup()
  agentAnimates('x')
  agentAnimates('y')
  session.commit()
  expect(marks()).toBe('x* y*')
  const sheetState = val(studio.atomP.historic.coreByProject[projectId])
    .sheetsById['Sheet' as never] as $IntentionalAny
  const tracks = (sheetState.sequencesById?.default ?? sheetState.sequence)
    .tracksByObject.Box
  const trackId = tracks.trackIdByPropPath[encodePathToProp(['x'])]
  studio.transaction(({stateEditors}) =>
    stateEditors.coreByProject.historic.sheetsById.sequence.deleteKeyframes({
      projectId,
      sheetId: 'Sheet',
      objectKey: 'Box',
      trackId,
      keyframeIds: [tracks.trackData[trackId].keyframes[0].id],
    } as never),
  )
  expect(marks()).toBe('x y*')
  // The agent editing it again makes it the agent's again.
  call('setEasing', {propPath: 'y', easing: 'easeIn'})
  call('clearAnimation', {propPath: 'x', value: 8})
  expect(marks()).toBe('x* y*')
})
