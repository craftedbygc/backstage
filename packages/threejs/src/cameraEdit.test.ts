/*
 * @jest-environment jsdom
 */
import {
  Euler,
  Group,
  MathUtils,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from 'three'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {types} from '@unseenco/backstage'
import type {ISheetObject} from '@unseenco/backstage'
import {pathTools} from '@unseenco/backstage/studio'
import {editablePartsOf, nearestEuler, startCameraEdit} from './cameraEdit'
import {registerObjectLink} from './objectRegistry'
import type {StudioLike} from './persistence'

const itFull = process.env.BACKSTAGE_LITE_TEST === '1' ? it.skip : it

const xyz = ({x, y, z}: Vector3 | Euler) => ({x, y, z})

async function setup({
  props = ['position', 'rotation'],
  parent = new Group(),
} = {}) {
  const {sheet, studio, ticker} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const camera = new PerspectiveCamera()
  camera.position.set(0, 0, 10)
  parent.add(camera)
  parent.updateWorldMatrix(true, true)
  const object: ISheetObject<any> = sheet.publicApi.object('Camera', {
    transform: Object.fromEntries(
      props.map((name) => [name, xyz(camera[name as 'position' | 'rotation'])]),
    ),
  })
  registerObjectLink(camera, object)
  object.onValuesChange((value) => {
    const {position, rotation} = value.transform as Record<
      string,
      {x: number; y: number; z: number} | undefined
    >
    if (position) camera.position.copy(position as Vector3)
    if (rotation) camera.rotation.set(rotation.x, rotation.y, rotation.z)
  })
  const tick = () => {
    ticker.tick()
    parent.updateWorldMatrix(true, true)
  }
  tick()
  const start = () => startCameraEdit(camera, studio.publicApi as StudioLike)!
  const read = () => {
    tick()
    return object.value.transform as Record<string, Vector3>
  }
  return {sheet, studio, camera, object, parent, start, read, tick}
}

/** Where it looks, in the world. */
const forwardOf = (camera: PerspectiveCamera) =>
  camera.getWorldDirection(new Vector3())

describe('startCameraEdit()', () => {
  it('moves a camera in its own directions, as one step to undo', async () => {
    const {studio, camera, start, read, tick} = await setup()
    const edit = start()
    edit.moveBy(1, 0, 0)
    edit.moveBy(2, 3, -4)
    edit.end(true)
    expect(read().position).toEqual({x: 2, y: 3, z: 6})
    tick()
    expect(camera.position.toArray()).toEqual([2, 3, 6])
    studio.undo()
    expect(read().position).toEqual({x: 0, y: 0, z: 10})
  })

  it('goes back when it is cancelled', async () => {
    const {camera, start, read, tick} = await setup()
    const edit = start()
    edit.aimBy(0.4, 0.1)
    tick()
    expect(camera.rotation.y).toBeCloseTo(-0.4)
    edit.end(false)
    expect(read().rotation.y).toBe(0)
    tick()
    expect(camera.rotation.y).toBe(0)
  })

  it('turns to the right and up in a turned parent, and stays level', async () => {
    const parent = new Group()
    parent.position.set(5, 0, 0)
    parent.rotation.y = Math.PI / 2
    const {camera, start, tick} = await setup({parent})
    const before = forwardOf(camera)
    const edit = start()
    edit.aimBy(0.3, 0.2)
    edit.end(true)
    tick()
    const after = forwardOf(camera)
    expect(Math.asin(after.y)).toBeCloseTo(0.2)
    // Clockwise from above is to the right
    expect(before.cross(after).y).toBeLessThan(0)
    const right = new Vector3(1, 0, 0).transformDirection(camera.matrixWorld)
    expect(right.y).toBeCloseTo(0)
  })

  it('moves in the world, whatever its parent does', async () => {
    const parent = new Group()
    parent.rotation.y = Math.PI / 2
    parent.scale.setScalar(2)
    const {camera, start, tick} = await setup({parent})
    const before = camera.getWorldPosition(new Vector3())
    const edit = start()
    edit.moveBy(0, 1, -2)
    edit.end(true)
    tick()
    const moved = camera.getWorldPosition(new Vector3()).sub(before)
    expect(moved.y).toBeCloseTo(1)
    expect(moved.dot(forwardOf(camera))).toBeCloseTo(2)
  })

  it('stops just short of straight up', async () => {
    const {camera, start, tick} = await setup()
    const edit = start()
    edit.aimBy(0, 3)
    edit.end(true)
    tick()
    const {x, y, z} = camera.rotation
    expect(MathUtils.radToDeg(x)).toBeCloseTo(89.9)
    expect([y, z].map((v) => Math.abs(v) < 1e-6)).toEqual([true, true])
  })

  itFull('changes the path that the camera is on', async () => {
    const {sheet, studio, camera, object, start, tick} = await setup()
    const fly = sheet.publicApi.object('Fly', {
      path: types.path({
        points: [
          [0, 0, 10],
          [0, 0, 0],
          [10, 0, 0],
        ],
      }),
    })
    tick()
    studio.publicApi.setSelection([object])
    tick()
    expect(pathTools!.pathUnder(object)).toBeUndefined()

    const {addClipsAtPlayhead} =
      await import('@unseenco/backstage/studio/sequenceClips/editClips')
    const {listClipSourceOptions} =
      await import('@unseenco/backstage/studio/sequenceClips/clipModel')
    const {privateAPI} = await import('@unseenco/backstage/privateAPIs')
    const internal = privateAPI(object) as never
    addClipsAtPlayhead([internal], listClipSourceOptions(internal)[0].source)
    studio.publicApi.setSelection([])
    sheet.getSequence().position = 0.5
    tick()

    const {time} = pathTools!.pathUnder(object)!
    expect(time).toBeGreaterThan(0)
    const before = camera.getWorldPosition(new Vector3())
    const pathBefore = JSON.stringify(fly.value.path)
    const edit = start()
    edit.moveBy(0, 1, 0)
    edit.end(true)
    tick()
    expect(JSON.stringify(fly.value.path)).not.toBe(pathBefore)
    expect(camera.position.y - before.y).toBeCloseTo(1, 1)
  })
})

it('says which props of a camera there are to edit', async () => {
  const {camera} = await setup({props: ['position']})
  expect(editablePartsOf(camera)).toEqual({move: true, aim: false})
  expect(editablePartsOf(new PerspectiveCamera())).toEqual({
    move: false,
    aim: false,
  })
})

describe('nearestEuler()', () => {
  it.each(['XYZ', 'YXZ', 'ZYX'] as const)(
    'keeps the rotation and does not jump (%s)',
    (order) => {
      let last = new Euler(0, 0, 0, order)
      for (let i = 0; i <= 200; i++) {
        const quaternion = new Quaternion().setFromAxisAngle(
          new Vector3(0, 1, 0),
          (i / 200) * 4 * Math.PI,
        )
        const next = nearestEuler(
          new Euler().setFromQuaternion(quaternion, order),
          last,
        )
        expect(
          Math.abs(new Quaternion().setFromEuler(next).dot(quaternion)),
        ).toBeCloseTo(1)
        for (const axis of ['x', 'y', 'z'] as const) {
          expect(Math.abs(next[axis] - last[axis])).toBeLessThan(0.1)
        }
        last = next
      }
      expect(last.y).toBeCloseTo(4 * Math.PI)
    },
  )
})
