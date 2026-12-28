/*
 * @jest-environment jsdom
 */
import {
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from 'three'
import type {Material, Mesh} from 'three'
import type {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import {isUnderHelperObject} from './debugObjects'
import {
  GIZMO_COLORS,
  createTransformGizmo,
  gizmoEnlargement,
  handleLook,
} from './transformGizmo'

type Mode = TransformControls['mode']

function setup(cameraAt = new Vector3(4, 3, 6)) {
  const element = document.createElement('div')
  Object.defineProperty(element, 'clientHeight', {value: 800})
  const camera = new PerspectiveCamera(40, 1, 0.1, 100)
  camera.position.copy(cameraAt)
  camera.lookAt(0, 0, 0)
  const scene = new Scene()
  const target = new Object3D()
  const gizmo = createTransformGizmo(camera, element)
  scene.add(target, gizmo.helper)
  gizmo.controls.attach(target)

  const setMode = (mode: Mode) => {
    gizmo.controls.setMode(mode)
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
  }
  /** Points at a place in the world, as moving the pointer there does. */
  const axisAt = (place: Vector3) => {
    const {x, y} = place.clone().project(camera)
    const pointer = Object.assign(new Vector2(x, y), {button: 0})
    gizmo.controls.pointerHover(pointer as unknown as PointerEvent)
    return gizmo.controls.axis as string | null
  }
  /** World units of one unit of the gizmo. */
  const scaleOf = () => {
    const scale = new Vector3()
    findHandles(gizmo.helper, 'X')[0].getWorldScale(scale)
    return scale.x
  }
  setMode('translate')
  return {gizmo, camera, scene, target, element, setMode, axisAt, scaleOf}
}

/** The handles of an axis that are drawn, in every mode. */
function findHandles(helper: Object3D, name: string): Object3D[] {
  const found: Object3D[] = []
  helper.traverseVisible((object) => {
    if (object.name === name && object.children.length > 0) found.push(object)
  })
  return found
}

const fillColorOf = (handle: Object3D) => {
  const meshes = handle.children as Array<Mesh<never, Material>>
  return (
    meshes[1].material as unknown as {color: {getHex(): number}}
  ).color.getHex()
}

describe('createTransformGizmo', () => {
  it('takes the place of the handles of the installed three', () => {
    const {gizmo, setMode} = setup()
    for (const [mode, names] of [
      ['translate', ['X', 'Y', 'Z', 'XY', 'YZ', 'XZ', 'XYZ']],
      ['rotate', ['X', 'Y', 'Z', 'E', 'XYZE']],
      ['scale', ['X', 'Y', 'Z', 'XY', 'YZ', 'XZ', 'XYZ']],
    ] as const) {
      setMode(mode)
      for (const name of names) {
        expect([mode, name, findHandles(gizmo.helper, name).length]).toEqual([
          mode,
          name,
          1,
        ])
      }
    }
  })

  it.each(['translate', 'scale'] as const)(
    'has handles on one side only to %s',
    (mode) => {
      const {setMode, axisAt, scaleOf} = setup()
      setMode(mode)
      const reach = 0.5 * scaleOf()
      expect(axisAt(new Vector3(reach, 0, 0))).toBe('X')
      expect(axisAt(new Vector3(0, reach, 0))).toBe('Y')
      expect(axisAt(new Vector3(0, 0, reach))).toBe('Z')
      // The handle of a plane may be in front of it
      expect(axisAt(new Vector3(-reach, 0, 0))).not.toBe('X')
      expect(axisAt(new Vector3(0, -reach, 0))).not.toBe('Y')
      expect(axisAt(new Vector3(0, 0, -reach))).not.toBe('Z')
    },
  )

  it('can grab the near side of a ring, and all of one that faces the camera', () => {
    const reach = (scale: number) => 0.5 * scale * Math.SQRT1_2
    const side = setup()
    side.setMode('rotate')
    const r = reach(side.scaleOf())
    expect(side.axisAt(new Vector3(r, 0, r))).toBe('Y')
    expect(side.axisAt(new Vector3(-r, 0, -r))).toBe(null)

    const front = setup(new Vector3(0, 0, 8))
    front.setMode('rotate')
    const f = reach(front.scaleOf())
    expect(front.axisAt(new Vector3(f, f, 0))).toBe('Z')
    expect(front.axisAt(new Vector3(-f, -f, 0))).toBe('Z')
  })

  it('grabs the centre even with an axis in front of it', () => {
    // Along Z, but not so much that three hides it
    const {setMode, axisAt} = setup(new Vector3(1.4, 0.5, 8))
    expect(axisAt(new Vector3())).toBe('XYZ')
    setMode('scale')
    expect(axisAt(new Vector3())).toBe('XYZ')
    setMode('rotate')
    expect(axisAt(new Vector3())).toBe('XYZE')
  })

  it('can be grabbed some px next to a line', () => {
    const {camera, axisAt, scaleOf} = setup()
    const place = new Vector3(0.4 * scaleOf(), 0, 0)
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
    const distance = camera.position.length()
    const px = (2 * distance * Math.tan((20 * Math.PI) / 180)) / 800
    expect(axisAt(place.clone().addScaledVector(up, -9 * px))).toBe('X')
    expect(axisAt(place.clone().addScaledVector(up, 9 * px))).toBe('X')
    expect(axisAt(place.clone().addScaledVector(right, 200 * px))).toBe(null)
  })

  it('shows what is under the pointer and what is dragged', () => {
    const {gizmo} = setup()
    const [x] = findHandles(gizmo.helper, 'X')
    const [y] = findHandles(gizmo.helper, 'Y')
    expect(fillColorOf(x)).toBe(GIZMO_COLORS.X)

    gizmo.controls.axis = 'X'
    expect(fillColorOf(x)).toBe(GIZMO_COLORS.hot)
    expect(fillColorOf(y)).toBe(GIZMO_COLORS.Y)

    const opacityOf = (handle: Object3D) =>
      ((handle.children[1] as Mesh).material as Material).opacity
    expect(opacityOf(y)).toBe(1)
    gizmo.controls.dragging = true
    expect(opacityOf(x)).toBe(1)
    expect(opacityOf(y)).toBeLessThan(0.5)

    gizmo.controls.dragging = false
    gizmo.controls.axis = null
    expect(fillColorOf(x)).toBe(GIZMO_COLORS.X)
    expect(opacityOf(y)).toBe(1)
  })

  it('counts as a helper, so it is not picked or framed', () => {
    const {gizmo} = setup()
    gizmo.helper.traverse((object) => {
      expect(isUnderHelperObject(object)).toBe(true)
    })
  })

  it('leaves the scene and frees everything when it is disposed', () => {
    const {gizmo, scene} = setup()
    const live = new Set<unknown>()
    gizmo.helper.traverse((object) => {
      const {geometry, material} = object as Partial<Mesh>
      for (const resource of [geometry, material as Material | undefined]) {
        if (!resource) continue
        live.add(resource)
        resource.addEventListener('dispose', () => live.delete(resource))
      }
    })
    gizmo.dispose()
    expect(live.size).toBe(0)
    expect(scene.children).not.toContain(gizmo.helper)
    expect(new Raycaster().intersectObject(scene, true)).toEqual([])
  })
})

describe('handleLook', () => {
  it('fades what a drag does not move along', () => {
    expect(handleLook('X', null, false)).toBe('idle')
    expect(handleLook('X', 'X', false)).toBe('hot')
    expect(handleLook('Y', 'X', false)).toBe('idle')
    expect(handleLook('Y', 'X', true)).toBe('faded')
    expect(handleLook('X', 'XZ', true)).toBe('idle')
    expect(handleLook('Y', 'XZ', true)).toBe('faded')
    expect(handleLook('XY', 'XYZ', true)).toBe('idle')
  })
})

describe('gizmoEnlargement', () => {
  it('makes the gizmo bigger on low canvases only', () => {
    expect(gizmoEnlargement(1080)).toBe(1)
    expect(gizmoEnlargement(700)).toBe(1)
    expect(gizmoEnlargement(500)).toBeCloseTo(1.4)
    expect(gizmoEnlargement(200)).toBe(1.6)
    expect(gizmoEnlargement(0)).toBe(1)
  })
})

describe('GIZMO_COLORS', () => {
  type Rgb = [number, number, number]
  const linear = (hex: number): Rgb =>
    [16, 8, 0].map((shift) => {
      const c = ((hex >> shift) & 255) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }) as Rgb
  // Machado, Oliveira and Fernandes (2009), without the cone type at all
  const VISIONS: Record<string, number[][]> = {
    full: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    protanopia: [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998],
    ],
    deuteranopia: [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881],
    ],
    tritanopia: [
      [1.255528, -0.076749, -0.178779],
      [-0.078411, 0.930809, 0.147602],
      [0.004733, 0.691367, 0.3039],
    ],
  }
  const see = (hex: number, vision: number[][]) => {
    const rgb = linear(hex)
    return vision.map((row) =>
      Math.min(
        Math.max(
          row.reduce((sum, k, i) => sum + k * rgb[i], 0),
          0,
        ),
        1,
      ),
    )
  }
  const oklab = ([r, g, b]: number[]) => {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ]
  }

  it.each(Object.keys(VISIONS))('are easy to tell apart with %s', (name) => {
    const {X, Y, Z} = GIZMO_COLORS
    for (const [a, b] of [
      [X, Y],
      [Y, Z],
      [X, Z],
    ]) {
      const [p, q] = [a, b].map((hex) => oklab(see(hex, VISIONS[name])))
      const difference = Math.hypot(...p.map((v, i) => v - q[i]))
      // 0.02 is a difference that can just be seen
      expect(difference).toBeGreaterThan(0.15)
    }
  })

  it('stand out from their outline, whatever is behind them', () => {
    const luminance = (hex: number) => {
      const [r, g, b] = linear(hex)
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const {outline, X, Y, Z, neutral, hot} = GIZMO_COLORS
    for (const color of [X, Y, Z, neutral, hot]) {
      const contrast = (luminance(color) + 0.05) / (luminance(outline) + 0.05)
      expect(contrast).toBeGreaterThan(4.5)
    }
  })
})
