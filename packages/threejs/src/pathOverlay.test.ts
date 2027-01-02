import {PerspectiveCamera, Vector3} from 'three'
import type {Mesh} from 'three'
import type {PathInView, PathTools} from '@unseenco/backstage/studio'
import {getPathSampler} from '@unseenco/backstage-shared/paths/createPathSampler'
import {
  handlesOf,
  listLookKeys,
} from '@unseenco/backstage-shared/paths/editPath'
import {toPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {PathOverlay, pickPath} from './pathOverlay'
import type {PathHandle} from './pathOverlay'

const size = {width: 200, height: 200}

function setup(handles: PathHandle[]) {
  const camera = new PerspectiveCamera(90, 1, 0.1, 100)
  camera.updateMatrixWorld()
  const line = Array.from({length: 21}, (_, i) => new Vector3(i - 10, 0, -10))
  const overlay = {
    handles: new Map([['a', handles]]),
    lines: new Map([['a', line]]),
  }
  // 10 units away, 1 unit is 10 px
  return (x: number, y: number) =>
    pickPath(overlay, camera, size, 100 + x * 10, 100 - y * 10)
}

describe('pickPath()', () => {
  const point: PathHandle = {type: 'point', id: 'p', at: new Vector3(3, 0, -10)}

  it('prefers a point over the line it is on', () => {
    const pick = setup([point])
    expect(pick(3.2, 0.2)?.handle).toBe(point)
    expect(pick(-5, 0.2)?.handle.type).toBe('line')
    expect(pick(-5, 3)).toBeUndefined()
  })

  it('takes the nearest handle, and none behind the camera', () => {
    const near: PathHandle = {
      type: 'handle',
      id: 'p',
      side: 'out',
      at: new Vector3(3.6, 0, -10),
    }
    const pick = setup([
      point,
      near,
      {type: 'look', id: 'k', at: new Vector3(0, 5, 10)},
    ])
    expect(pick(3.5, 0)?.handle).toBe(near)
    expect(pick(0, -5)).toBeUndefined()
  })
})

describe('PathOverlay', () => {
  const maths = {getPathSampler, handlesOf, listLookKeys}
  const createOverlay = () => {
    const overlay = new PathOverlay(maths as unknown as PathTools['maths'])
    overlay.update(new PerspectiveCamera(), 200)
    return overlay
  }
  const createView = (
    points: number,
    rest: Partial<PathInView> = {},
  ): PathInView => ({
    id: `${points} points`,
    path: toPathValue({
      points: Array.from({length: points}, (_, i) => [i, i % 2, -10]),
      look: [{to: 'ahead'}, {after: 0, k: 0.5, to: [0, 5, 0]}],
    })!,
    host: undefined,
    time: undefined,
    selected: undefined,
    ...rest,
  })
  const meshesOf = ({group}: PathOverlay) => group.children as Mesh[]
  /** What can be seen of it, in the order it is drawn. */
  const pictureOf = (overlay: PathOverlay) =>
    meshesOf(overlay)
      .filter((mesh) => mesh.visible)
      .sort((a, b) => a.renderOrder - b.renderOrder)
      .map(({geometry, material, position, scale, renderOrder}) => ({
        places: [...geometry.getAttribute('position').array],
        material: {...(material as object), uuid: '', id: 0},
        position: position.toArray(),
        scale: scale.toArray(),
        renderOrder,
      }))

  // `WebGPURenderer` never lets go of a mesh whose material is still in use
  it('draws with the same meshes while the playhead moves', () => {
    const overlay = createOverlay()
    const meshes = new Set<Mesh>()
    const geometries = new Set<unknown>()
    const places = new Set<string>()
    for (let i = 0; i < 50; i++) {
      // Out of the clip at times
      const time = i % 10 === 9 ? undefined : i / 50
      overlay.draw([createView(3, {time})])
      for (const mesh of meshesOf(overlay)) {
        meshes.add(mesh)
        geometries.add(mesh.geometry)
      }
      places.add(JSON.stringify(pictureOf(overlay)))
    }
    // 2 lines, and 2 meshes for each of 3 points, the look key and the camera
    expect(meshes.size).toBe(12)
    expect(geometries.size).toBe(4)
    expect(places.size).toBe(46)
    overlay.dispose()
  })

  it('looks the same as a new one after other paths and selections', () => {
    const overlay = createOverlay()
    const look = createView(3).path.look[1].id
    const drawings = [
      [createView(3, {time: 0.2})],
      [createView(5), createView(3, {time: 0.4})],
      [createView(3, {selected: {type: 'look', id: look}})],
      [],
      [createView(4, {time: 0.9}), createView(2)],
    ]
    const point = createView(3)
    point.selected = {type: 'point', id: point.path.points[1].id}
    for (const views of [...drawings, [point], ...drawings]) {
      overlay.draw(views)
      const fresh = createOverlay()
      fresh.draw(views)
      expect(pictureOf(overlay)).toEqual(pictureOf(fresh))
      expect([...overlay.handles]).toEqual([...fresh.handles])
      fresh.dispose()
    }
    overlay.dispose()
  })

  it('frees the shape of a line that gets more or fewer points', () => {
    const overlay = createOverlay()
    overlay.draw([createView(3)])
    const freed = jest.fn()
    const before = meshesOf(overlay).slice(0, 2)
    for (const {geometry} of before) {
      geometry.addEventListener('dispose', freed)
    }
    overlay.draw([createView(3, {time: 0.5})])
    expect(freed).not.toHaveBeenCalled()
    overlay.draw([createView(4)])
    expect(freed).toHaveBeenCalledTimes(2)
    overlay.dispose()
  })
})
