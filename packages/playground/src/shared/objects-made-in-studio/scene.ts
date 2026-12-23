import {
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import type {Texture} from 'three'

const room = 0x0c231d

/** An empty room: a floor, two lights and a camera. Studio adds the rest. */
export function createScene(environment: Texture) {
  const scene = new Scene()
  scene.name = 'Room'
  scene.background = new Color(room)
  scene.fog = new Fog(room, 12, 26)
  scene.environment = environment
  scene.environmentIntensity = 0.5

  const floor = new Mesh(
    new PlaneGeometry(80, 80),
    new MeshStandardMaterial({color: 0x17473a, roughness: 0.42}),
  )
  floor.name = 'Floor'
  // Half a unit down, so a new shape stands on it.
  floor.position.y = -0.5
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true

  const key = new DirectionalLight(0xfff1dc, 2.2)
  key.name = 'Key light'
  key.position.set(-5, 8, 5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 6
  key.shadow.normalBias = 0.02
  key.shadow.bias = -0.0003
  Object.assign(key.shadow.camera, {
    left: -7,
    right: 7,
    top: 6,
    bottom: -6,
    near: 1,
    far: 24,
  })
  const sky = new HemisphereLight(0x9fd8c4, 0x0a1f19, 0.6)
  sky.name = 'Sky'

  const camera = new PerspectiveCamera(28, 1, 0.1, 100)
  camera.name = 'Camera'
  camera.position.set(0, 2.3, 11.5)
  camera.lookAt(0, 0.95, 0)

  scene.add(floor, key, sky, camera)
  return {scene, camera}
}

type Rgb = {r: number; g: number; b: number}

/** A glowing tube through a list of positions, from left to right. */
export function createNeon() {
  const group = new Group()
  const material = new MeshBasicMaterial()
  const tube = new Mesh(new TubeGeometry(), material)
  const caps = [0, 1].map(
    () => new Mesh(new SphereGeometry(1, 24, 16), material),
  )
  // A tube is no light in three.js, so three small ones follow it.
  const glow = [0.12, 0.5, 0.88].map((at) => ({
    at,
    light: new PointLight(0xffffff, 0, 0, 1.8),
  }))
  group.add(tube, ...caps, ...glow.map(({light}) => light))

  const look = {color: new Color(), power: 4, thickness: 0.05, tension: 0.5}
  let closed = false
  let drawn = ''

  return {
    group,
    set(v: {
      color: Rgb
      power: number
      thickness: number
      tension: number
      closed: boolean
    }) {
      look.color.setRGB(v.color.r, v.color.g, v.color.b, 'srgb')
      look.power = v.power
      look.thickness = v.thickness
      look.tension = v.tension
      closed = v.closed
      material.color.copy(look.color).multiplyScalar(v.power)
      for (const {light} of glow) {
        light.color.copy(look.color)
        light.intensity = v.power * 0.7
      }
    },
    /** Call it every frame: it only rebuilds the tube when something moved. */
    follow(points: Array<{x: number; y: number; z: number}>) {
      const path = points
        .map(({x, y, z}) => new Vector3(x, y, z))
        .sort((a, b) => a.x - b.x)
        // A duplicate starts exactly where the original is.
        .filter((p, i, all) => i === 0 || p.distanceTo(all[i - 1]) > 0.01)
      const {thickness, tension} = look
      const key = [thickness, tension, closed, ...path.map((p) => p.toArray())]
      if (String(key) === drawn) return
      drawn = String(key)
      group.visible = path.length > 1
      if (!group.visible) return

      const loops = closed && path.length > 2
      const curve = new CatmullRomCurve3(path, loops, 'catmullrom', tension)
      tube.geometry.dispose()
      tube.geometry = new TubeGeometry(
        curve,
        path.length * 40,
        thickness,
        16,
        loops,
      )
      caps.forEach((cap, end) => {
        cap.visible = !loops
        cap.scale.setScalar(thickness)
        curve.getPoint(end, cap.position)
      })
      for (const {at, light} of glow) curve.getPointAt(at, light.position)
    },
  }
}
