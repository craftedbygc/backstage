import {
  AnimationClip,
  Group,
  PerspectiveCamera,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from 'three'
import {samplePath} from '@unseenco/backstage'
import {pathFromGLB} from './pathFromGLB'

/** A camera that goes round the origin while it looks at it. */
function orbiting(name = 'Camera') {
  const scene = new Group()
  const camera = new PerspectiveCamera()
  camera.name = name.replace(/ /g, '_')
  camera.userData.name = name
  scene.add(camera)
  const times: number[] = []
  const positions: number[] = []
  const rotations: number[] = []
  const at = (i: number) => {
    const angle = (i / 30) * Math.PI
    return new Vector3(Math.sin(angle) * 5, 1, Math.cos(angle) * 5)
  }
  for (let i = 0; i <= 30; i++) {
    camera.position.copy(at(i))
    camera.lookAt(0, 0, 0)
    times.push(i / 10)
    positions.push(...camera.position.toArray())
    rotations.push(...camera.quaternion.toArray())
  }
  camera.position.set(9, 9, 9)
  camera.quaternion.copy(new Quaternion())
  const clip = new AnimationClip('Move', -1, [
    new VectorKeyframeTrack(`${camera.name}.position`, times, positions),
    new QuaternionKeyframeTrack(`${camera.name}.quaternion`, times, rotations),
  ])
  return {gltf: {scene, animations: [clip]}, camera, at}
}

describe('pathFromGLB()', () => {
  it('follows an animated camera, by the name it had in Blender', () => {
    const {gltf, camera, at} = orbiting('My cam')
    const path = pathFromGLB(gltf, {camera: 'My cam'})
    expect(path.points.length).toBeLessThan(12)
    for (const i of [0, 7, 15, 30]) {
      const {position, rotation} = samplePath(path, i / 30)
      expect(at(i).distanceTo(new Vector3().copy(position))).toBeLessThan(0.15)
      camera.position.copy(at(i))
      camera.lookAt(0, 0, 0)
      const looks = new PerspectiveCamera()
      looks.rotation.set(rotation.x, rotation.y, rotation.z)
      expect(looks.quaternion.angleTo(camera.quaternion)).toBeLessThan(0.05)
    }
  })

  it('leaves the scene as it was', () => {
    const {gltf, camera} = orbiting()
    pathFromGLB(gltf, {camera: 'Camera'})
    expect(camera.position.toArray()).toEqual([9, 9, 9])
  })

  it('takes the points and handles of a curve, with y up', () => {
    const scene = new Group()
    const curve = new Group()
    curve.name = 'Path'
    curve.position.set(10, 0, 0)
    curve.userData.backstage_path = JSON.stringify({
      closed: true,
      points: [
        [
          [1, 2, 3],
          [0, 2, 3],
          [2, 2, 3],
        ],
        [[4, 5, 6]],
      ],
    })
    scene.add(curve)
    expect(pathFromGLB({scene}, {curve: 'Path'})).toEqual({
      closed: true,
      points: [
        {id: 'p1', pos: [11, 3, -2], in: [-1, 0, 0], out: [1, 0, 0]},
        {id: 'p2', pos: [14, 6, -5]},
      ],
    })
  })

  it('says what is wrong', () => {
    const {gltf} = orbiting()
    expect(() => pathFromGLB(gltf, {camera: 'Nope'})).toThrow(/"Camera"/)
    expect(() => pathFromGLB(gltf, {curve: 'Camera'})).toThrow(/add-on/)
    expect(() => pathFromGLB({scene: gltf.scene}, {camera: 'Camera'})).toThrow(
      /doesn't move/,
    )
  })
})
