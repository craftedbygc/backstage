/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {toPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import * as t from '@unseenco/backstage/propTypes'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {prism, val} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {pathTools} from '@unseenco/backstage/studio'
import {calculateSequenceEditorTree} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {
  getEditableLeafPaths,
  getClipsOfObject,
  listClipSourceOptions,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {addClipsAtPlayhead} from '@unseenco/backstage/studio/sequenceClips/editClips'
import {
  closeOpenClip,
  getOpenClip,
  toggleOpenClip,
} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {makePropSequenced} from '@unseenco/backstage/studio/propEditors/propEdits'
import {selectOnlyRow} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineMultiSelect'
import {startPickingObject} from './objectPicking'
import {addPartAt, removePart} from './pathEdits'
import {findFastTurns, speedGraph} from './pathGraph'
import {partAtPlayhead, partAtTime} from './pathLane'
import type {PathInView} from './pathTools'

const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

const line = {
  points: [
    [0, 0, 10],
    [0, 0, 0],
    [10, 0, 0],
  ] as Array<[number, number, number]>,
}

async function setup() {
  const s = await setupTestSheet({staticOverrides: {byObject: {}}})
  const fly = privateAPI(
    s.sheet.publicApi.object('Fly', {path: t.path(line)}),
  ) as SheetObject
  const camera = privateAPI(
    s.sheet.publicApi.object('Camera', {
      transform: {
        position: {x: 0, y: 0, z: 0},
        rotation: {x: 0, y: 0, z: 0},
      },
    }),
  ) as SheetObject
  s.ticker.tick()

  const addClip = () => {
    const [option] = listClipSourceOptions(camera)
    addClipsAtPlayhead([camera], option.source)
    s.ticker.tick()
    return getClipsOfObject(camera, 'default' as $IntentionalAny)[0]
  }
  const select = (...objects: SheetObject[]) => {
    s.studio.publicApi.setSelection(
      objects.map((o) => o.publicApi) as $IntentionalAny,
    )
    s.ticker.tick()
  }
  const tick = () => s.ticker.tick()
  return {...s, fly, camera, addClip, select, tick}
}

afterEach(() => closeOpenClip())

describeFull('a clip of a path', () => {
  test('moves the object along it, and its rows are its points and look', async () => {
    const {fly, camera, sheet, studio, addClip} = await setup()
    const clip = addClip()
    expect(clip.clip.source).toEqual({
      sheetId: 'Sheet',
      objectKey: 'Fly',
      pathProp: '["path"]',
    })
    sheet.getSequence().position = clip.clip.duration
    const {position} = (camera.publicApi.value as $IntentionalAny).transform
    expect(position.x).toBeCloseTo(10)

    const rows = () => {
      const out: string[] = []
      const visit = (leaf: $IntentionalAny) => {
        out.push(leaf.type === 'pathLane' ? leaf.lane : leaf.type)
        leaf.children?.forEach(visit)
      }
      prism(() => calculateSequenceEditorTree(sheet, studio))
        .getValue()
        .children.forEach(visit)
      return out
    }
    expect(rows()).toEqual(['sheetObject', 'sequenceClip'])
    toggleOpenClip(camera, clip)
    expect(rows()).toEqual(['sheetObject', 'sequenceClip', 'points', 'look'])
    expect(fly.publicApi).toBeTruthy()
  })
})

describeFull('what is at the playhead', () => {
  test('is a point or look key within half a frame, inside the clip', async () => {
    const {fly, camera, sheet, addClip, tick} = await setup()
    sheet.getSequence().position = 4
    const clip = addClip()
    const {start, duration} = clip.clip
    expect(start).toBe(4)
    const pathRef = {obj: fly, pathProp: ['path']}
    const path = () => (fly.publicApi.value as $IntentionalAny).path
    const at = (time: number, type: 'point' | 'look' = 'point') => {
      sheet.getSequence().position = start + time * duration
      tick()
      return prism(() => partAtPlayhead(camera, clip, path(), type)).getValue()
    }
    const frame = 1 / 60 / duration

    addPartAt(pathRef, 'point', 0.3)
    addPartAt(pathRef, 'look', 0.3)
    tick()
    const point = at(0.3)!
    expect(path().points[1].id).toBe(point.id)
    expect(at(0.3 + frame * 0.4)).toEqual(point)
    expect(at(0.3 + frame)).toBeUndefined()
    expect(at(0.3, 'look')).toEqual({type: 'look', id: path().look[1].id})
    sheet.getSequence().position = 1
    tick()
    expect(
      prism(() => partAtPlayhead(camera, clip, path(), 'point')).getValue(),
    ).toBeUndefined()

    removePart(pathRef, point)
    tick()
    expect(at(0.3)).toBeUndefined()
    expect(at(0.3, 'look')).toBeTruthy()
  })

  test('is a point for as long as the camera waits there', () => {
    const [first, second, third] = line.points
    const path = toPathValue({
      points: [first, {pos: second, at: 0.4, hold: 0.2}, third],
      closed: true,
    })!
    const id = (time: number) => partAtTime(path, 'point', time, 0)?.id
    expect([0.4, 0.5, 0.6].map(id)).toEqual(Array(3).fill(path.points[1].id))
    expect(id(0.65)).toBeUndefined()
    // Back at the first point
    expect(id(1)).toBe(path.points[0].id)
  })
})

describeFull('selecting in the outline', () => {
  test('keeps a path unfolded', async () => {
    const {fly, camera, addClip, tick} = await setup()
    toggleOpenClip(camera, addClip())
    selectOnlyRow({object: fly, variant: 'default' as $IntentionalAny})
    tick()
    expect(getOpenClip()).toBeTruthy()
  })
})

describeFull('a path prop', () => {
  test('never gets a track, not even with the rest of its object', async () => {
    const {fly, studio} = await setup()
    studio.transaction(({stateEditors}) => {
      for (const path of getEditableLeafPaths(
        fly,
        fly.template.staticConfig,
        [],
        'default' as $IntentionalAny,
      )) {
        makePropSequenced(
          stateEditors,
          fly,
          path,
          'default' as $IntentionalAny,
          fly.template.staticConfig,
        )
      }
    })
    const {projectId, sheetId} = fly.address
    expect(
      val(
        studio.atomP.historic.coreByProject[projectId].sheetsById[sheetId]
          .sequencesById,
      ),
    ).toBeUndefined()
  })
})

describeFull('pathTools', () => {
  test('gives the paths of what is selected, and where the camera is on them', async () => {
    const {fly, camera, sheet, addClip, select, tick} = await setup()
    sheet.getSequence().position = 2
    const {clip} = addClip()
    let views: PathInView[] = []
    const stop = pathTools!.onPathsInView((next) => (views = next))

    select()
    expect(views).toEqual([])
    select(fly)
    expect(views).toHaveLength(1)
    expect(views[0].host).toBe(camera.publicApi)
    // The path is there once, however it got there
    select(fly, camera)
    expect(views).toHaveLength(1)

    sheet.getSequence().position = clip.start + clip.duration / 2
    tick()
    expect(views[0].time).toBeCloseTo(0.5)
    sheet.getSequence().position = clip.start - 1
    tick()
    expect(views[0].time).toBeUndefined()
    stop()
  })

  test('has the path under an object that is not selected', async () => {
    const {fly, camera, sheet, addClip, select, tick} = await setup()
    sheet.getSequence().position = 2
    const {clip} = addClip()
    select()
    sheet.getSequence().position = clip.start + clip.duration / 2
    tick()
    const {pathUnder, edit, maths} = pathTools!
    expect(pathUnder(fly.publicApi)).toBeUndefined()
    const view = pathUnder(camera.publicApi)!
    expect(view.time).toBeCloseTo(0.5)

    const {id} = view.path.points[1]
    const change = edit(view)
    change.set(maths.movePoint(view.path, id, [1, 0, 0]))
    change.end(true)
    tick()
    expect(pathUnder(camera.publicApi)!.path.points[1].pos[0]).toBe(1)

    sheet.getSequence().position = clip.start - 1
    tick()
    expect(pathUnder(camera.publicApi)).toBeUndefined()
  })

  test('an edit is one step to undo', async () => {
    const {fly, studio, select, tick} = await setup()
    let views: PathInView[] = []
    const stop = pathTools!.onPathsInView((next) => (views = next))
    select(fly)
    const {movePoint} = pathTools!.maths
    const [view] = views
    const {id} = view.path.points[1]
    const readX = () => {
      tick()
      return views[0].path.points[1].pos[0]
    }

    const edit = pathTools!.edit(view)
    edit.set(movePoint(view.path, id, [1, 0, 0]))
    edit.set(movePoint(view.path, id, [2, 0, 0]))
    expect(readX()).toBe(2)
    edit.end(false)
    expect(readX()).toBe(0)

    edit.set(movePoint(view.path, id, [3, 0, 0]))
    edit.set(movePoint(view.path, id, [4, 0, 0]))
    edit.end(true)
    expect(readX()).toBe(4)
    studio.undo()
    expect(readX()).toBe(0)

    pathTools!.select(view, {type: 'point', id})
    tick()
    expect(views[0].selected).toEqual({type: 'point', id})
    pathTools!.deselect()
    tick()
    expect(views[0].selected).toBeUndefined()
    stop()
  })
})

describeFull('picking an object', () => {
  const press = (type: string, target: EventTarget, init = {}) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      ...init,
    })
    target.dispatchEvent(event)
    return event
  }

  const start = (objectAt: () => unknown) => {
    const highlight = jest.fn()
    const remove = pathTools!.addObjectPicker({
      objectAt: objectAt as $IntentionalAny,
      highlight,
    })
    const onHover = jest.fn()
    const onEnd = jest.fn()
    startPickingObject({accepts: () => true, opener: null, onHover, onEnd})
    return {highlight, onHover, onEnd, remove}
  }

  test('shows what is under the pointer, and a click chooses it', () => {
    const pearl = {}
    const onPage = jest.fn()
    document.body.addEventListener('click', onPage)
    const {highlight, onHover, onEnd, remove} = start(() => pearl)

    press('pointermove', document.body)
    expect(highlight).toHaveBeenLastCalledWith(pearl)
    expect(onHover).toHaveBeenLastCalledWith(pearl)

    press('click', document.body)
    expect(onEnd.mock.calls).toEqual([[pearl]])
    expect(highlight).toHaveBeenLastCalledWith(undefined)
    // The page never saw the click, and sees the next one
    expect(onPage).not.toHaveBeenCalled()
    press('click', document.body)
    expect(onPage).toHaveBeenCalledTimes(1)
    document.body.removeEventListener('click', onPage)
    remove()
  })

  test('goes on after a click next to every object, until Escape', () => {
    const {onEnd, remove} = start(() => undefined)
    press('click', document.body)
    expect(onEnd).not.toHaveBeenCalled()
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))
    expect(onEnd.mock.calls).toEqual([[undefined]])
    remove()
  })
})

describe('the graph of a path', () => {
  const path = toPathValue({...line, easeIn: 0.5, easeOut: 0})!

  test('is as high as the path is fast', () => {
    const heights = speedGraph(path)
      .split(' ')
      .slice(1, -1)
      .map((p) => 100 - Number(p.split(',')[1]))
    expect(heights[0]).toBeCloseTo(0, 0)
    expect(Math.max(...heights)).toBe(100)
    expect(heights[heights.length - 1]).toBeGreaterThan(90)
  })

  test('marks where it turns too fast, which depends on how long it takes', () => {
    const nowhere = () => undefined
    const turn = toPathValue({
      ...line,
      look: [
        {to: {type: 'angle', yaw: 0, pitch: 0}},
        {after: 1, k: 0, to: {type: 'angle', yaw: 2, pitch: 0}},
      ],
    })!
    const [fast] = findFastTurns(turn, nowhere, 0.5)
    expect(fast.speed).toBeGreaterThan(120)
    expect(fast.to).toBeLessThan(0.7)
    expect(findFastTurns(turn, nowhere, 60)).toEqual([])
  })
})
