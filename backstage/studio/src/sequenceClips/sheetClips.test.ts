/*
 * @jest-environment jsdom
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import type {ISheet} from '@unseenco/backstage'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {prism, val} from '@unseenco/backstage/dataverse'
import {
  getAiPreviewSession,
  runToolSync,
} from '@unseenco/backstage/studio/ai/index'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {calculateSequenceEditorTree} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {setSequencerFilterQuery} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequencerFilter'
import {nameOfClip} from '@unseenco/backstage/studio/remoteVersions/merge/describe'
import {changeSteps} from '@unseenco/backstage/studio/remoteVersions/unsavedChanges'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {
  getClipProblem,
  getClipsOfObject,
  listSheetClipOptions,
  readClipRange,
} from './clipModel'
import {canUnfoldClip} from './openClip'
import {
  addSheetClipAtPlayhead,
  addressOfClip,
  editClip,
  openClipSource,
  removeClip,
  trimClip,
} from './editClips'

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

type Json = Record<string, $IntentionalAny>

const sheetState = (length: number, tracksByObject: Json = {}): Json => ({
  staticOverrides: {byObject: {}},
  sequencesById: {
    default: {
      type: 'PositionalSequence',
      length,
      subUnitsPerUnit: 60,
      tracksByObject,
    },
  },
})

/** `Box.x` goes from 0 to 40 in the 4 seconds of `Background`. */
async function setup() {
  const s = await setupTestProject({
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: [],
    sheetsById: {
      Background: sheetState(4, {
        Box: {
          trackIdByPropPath: {'["x"]': 'x'},
          trackData: {
            x: {
              type: 'BasicKeyframedTrack',
              keyframes: [0, 4].map((position) => ({
                id: `k${position}`,
                position,
                value: position * 10,
                handles: [1, 1, 0, 0],
                connectedRight: true,
              })),
            },
          },
        },
      }),
      Page: sheetState(5),
      'Only saved': sheetState(7),
    },
  } as $IntentionalAny as ProjectState_Historic)
  const {projectPublic, project, studio} = s
  const background = projectPublic.sheet('Background')
  const box = privateAPI(background.object('Box', {x: 0}))
  const page = projectPublic.sheet('Page')
  const hostOf = (sheet: ISheet) => privateAPI(sheet).getWholeSheetObject()!
  const clips = (sheet = page): SequenceClip[] =>
    prism(() =>
      getClipsOfObject(hostOf(sheet), DEFAULT_SEQUENCE_VARIANT),
    ).getValue()
  const xAt = (...positions: number[]) =>
    positions.map((p) => {
      page.sequence.position = p
      return Math.round((val(box.getValues().getValue()) as Json).x)
    })
  const projectId = project.address.projectId as string
  const saved = () =>
    JSON.stringify(
      val(studio.atomP.historic.coreByProject[project.address.projectId]),
    )
  return {...s, projectId, background, page, hostOf, clips, xAt, saved}
}

describeFull('sheet clips in Studio', () => {
  test('are added at the playhead, moved, trimmed and removed, with undo', async () => {
    const {studio, page, hostOf, clips, xAt, saved} = await setup()
    const empty = saved()
    page.sequence.position = 3
    addSheetClipAtPlayhead(privateAPI(page), 'Background')
    expect(clips().map(({clip}) => clip)).toEqual([
      {
        type: 'SequenceClipTrack',
        source: {sheetId: 'Background', objectKey: expect.any(String)},
        start: 3,
        duration: 4,
        sourceStart: 0,
        sourceEnd: 4,
      },
    ])
    expect(privateAPI(page).getSequence().length).toBe(7)
    expect(xAt(3, 4, 7)).toEqual([0, 10, 40])

    const host = hostOf(page)
    const edit = (patch: Json) =>
      studio.transaction((api) =>
        editClip(api, addressOfClip(host, clips()[0]), patch),
      )
    edit({start: 1})
    expect(xAt(1, 2)).toEqual([0, 10])
    studio.undo()
    expect(xAt(3, 4)).toEqual([0, 10])

    const {clip} = clips()[0]
    edit(trimClip(clip, readClipRange(host.template.project, clip), 'start', 4))
    expect(clips()[0].clip).toMatchObject({
      start: 4,
      duration: 3,
      sourceStart: 1,
    })
    expect(xAt(4, 5)).toEqual([10, 20])
    studio.undo()

    removeClip(host, clips()[0])
    expect(clips()).toEqual([])
    studio.undo()
    expect(clips()).toHaveLength(1)
    studio.undo()
    expect(saved()).toBe(empty)
  })

  test('the sheet added follows, even when it was the last one moved', async () => {
    const {background, page} = await setup()
    page.sequence.position = 1
    background.sequence.position = 3
    addSheetClipAtPlayhead(privateAPI(page), 'Background')
    expect(background.sequence.position).toBe(0)
  })

  test('a sheet cannot be added to itself, or to one that it plays', async () => {
    const {project, background, page, clips} = await setup()
    addSheetClipAtPlayhead(privateAPI(page), 'Page')
    expect(clips()).toEqual([])

    addSheetClipAtPlayhead(privateAPI(page), 'Background')
    addSheetClipAtPlayhead(privateAPI(background), 'Page')
    expect(clips(background)).toEqual([])
    const options = (sheetId: string) =>
      listSheetClipOptions(project, sheetId).map((o) => [
        o.sheetId,
        o.length,
        o.isLoop,
      ])
    expect(options('Background')).toEqual([
      ['Only saved', 7, false],
      ['Page', 5, true],
    ])
    expect(options('Page')).toEqual([
      ['Background', 4, false],
      ['Only saved', 7, false],
    ])
  })

  test('says why a clip does nothing', async () => {
    const {page, hostOf, clips} = await setup()
    addSheetClipAtPlayhead(privateAPI(page), 'Background')
    addSheetClipAtPlayhead(privateAPI(page), 'Only saved')
    const problems = clips().map((c) => getClipProblem(hostOf(page), c))
    expect(problems).toHaveLength(2)
    expect(problems).toEqual(
      expect.arrayContaining([
        undefined,
        expect.stringMatching(/Only saved.*isn't on this page/),
      ]),
    )
  })

  test('have a row of their own at the top, which the filter finds by sheet', async () => {
    const {studio, page, clips} = await setup()
    page.object('Title', {y: 0})
    const rows = () =>
      prism(() => calculateSequenceEditorTree(privateAPI(page), studio))
        .getValue()
        .children.map((c) => 'displayLabel' in c && c.displayLabel)
    expect(rows()).toEqual([])
    addSheetClipAtPlayhead(privateAPI(page), 'Background')
    expect(rows()).toEqual(['Sheets'])
    setSequencerFilterQuery('backgr')
    expect(rows()).toEqual(['Sheets'])
    setSequencerFilterQuery('title')
    expect(rows()).toEqual([])
    setSequencerFilterQuery('')

    // Nothing else lists what carries them
    expect(clips()).toHaveLength(1)
    expect(privateAPI(page).getObjects()).toHaveLength(1)
    expect(
      Object.keys(val(privateAPI(page).template.objectTemplatesP)),
    ).toEqual(['Title'])
  })

  test('select the sheet, and open the one they play', async () => {
    const {page, background, hostOf, clips} = await setup()
    addSheetClipAtPlayhead(privateAPI(page), 'Background')
    const host = hostOf(page)
    selectSheetObjectInOutline(host)
    expect(getOutlineSelection()).toEqual([privateAPI(page)])
    const {source} = clips()[0].clip
    expect(prism(() => canUnfoldClip(host, source)).getValue()).toBe(false)
    openClipSource(host, source)
    expect(getOutlineSelection()).toEqual([privateAPI(background)])
  })

  test('are named by their sheet in lists of changes', async () => {
    const {page, clips} = await setup()
    addSheetClipAtPlayhead(privateAPI(page), 'Background')
    const {clip} = clips()[0]
    expect(nameOfClip(clip as $IntentionalAny)).toBe('Background')
    expect(
      changeSteps({
        projectId: 'P',
        sheetId: 'Page',
        objectKey: clip.source.objectKey,
      }).map((s) => s.label),
    ).toEqual(['P', 'Page', 'Sheets'])
  })
})

describeFull('sheet clips with the agent tools', () => {
  const ok = (name: string, args: Json): Json => {
    const res = runToolSync(name, args)
    if (!res.ok) throw new Error(JSON.stringify(res.error))
    return res.result as Json
  }
  const err = (name: string, args: Json): Json => {
    const res = runToolSync(name, args)
    if (res.ok) throw new Error(`Expected an error: ${JSON.stringify(res)}`)
    return res.error
  }

  test('are added, described, changed and removed', async () => {
    const {projectId, studio, xAt} = await setup()
    const object = `${projectId}::Page`
    const source = {sheetId: 'Background'}
    expect(ok('addClip', {object, source, start: 1}).edit).toBe(
      'Page: play Background, 1s to 5s',
    )
    expect(xAt(1, 3)).toEqual([0, 20])

    const describe = (sheetId: string) =>
      ok('describeProject', {projectId, sheetId}).sheets[0]
    const {sheetClips} = describe('Page')
    expect(sheetClips).toEqual([
      {
        clipId: expect.any(String),
        source,
        start: 1,
        duration: 4,
        sourceStart: 0,
        sourceEnd: 4,
      },
    ])
    expect(describe('Background').playedByClips).toEqual(['Page'])

    const {clipId} = sheetClips[0]
    ok('updateClip', {
      object: {projectId, sheetId: 'Page'},
      clipId,
      start: 2,
      duration: 2,
      sourceStart: 2,
    })
    expect(xAt(2, 3)).toEqual([20, 30])
    ok('removeClip', {object, clipId})
    expect(describe('Page')).not.toHaveProperty('sheetClips')
    getAiPreviewSession(studio).discard()
  })

  test('explain what is wrong', async () => {
    const {projectId, page, studio} = await setup()
    page.object('Title', {y: 0})
    const object = `${projectId}::Page`
    const add = (extra: Json) =>
      err('addClip', {
        object,
        source: {sheetId: 'Background'},
        start: 0,
        ...extra,
      })
    expect(add({mode: 'add'})).toMatchObject({
      code: 'UNSUPPORTED',
      path: 'mode',
    })
    expect(add({source: {sheetId: 'Page'}})).toMatchObject({
      code: 'UNSUPPORTED',
      path: 'source.sheetId',
    })
    expect(add({source: {sheetId: 'Nope'}})).toMatchObject({
      code: 'SHEET_NOT_FOUND',
      hint: expect.stringMatching(/"Background"/),
    })
    expect(add({source: {sheetId: 'Background', variant: 'mobile'}}).path).toBe(
      'source.variant',
    )
    expect(add({source: {sheetId: 'Background', objectKey: 'Box'}}).path).toBe(
      'source.objectKey',
    )
    expect(add({object: `${object}::Title`}).hint).toMatch(/projectId, sheetId/)

    ok('addClip', {object, source: {sheetId: 'Background'}, start: 0})
    expect(
      add({object: `${projectId}::Background`, source: {sheetId: 'Page'}}).code,
    ).toBe('UNSUPPORTED')
    getAiPreviewSession(studio).discard()
  })
})
