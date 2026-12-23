/*
 * @jest-environment jsdom
 */
import {
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
} from 'three'
import {registerObjectLink} from './objectRegistry'
import {createClickTracker, setupSelectionSync} from './selectionSync'
import type {PointerLike} from './selectionSync'

const target = new EventTarget()
/** Fields sit on the prototype, as they do on a real `PointerEvent`. */
const press = (over: Partial<PointerLike> = {}): PointerLike =>
  Object.create({
    clientX: 10,
    clientY: 10,
    button: 0,
    pointerId: 1,
    target,
    ...over,
  })

describe('createClickTracker', () => {
  it('accepts a primary press and release on the same element', () => {
    const t = createClickTracker()
    t.down(press())
    expect(t.up(press({clientX: 11}))).toBe(true)
  })

  it('rejects drags, other buttons, other pointers and other elements', () => {
    const t = createClickTracker()
    t.down(press())
    expect(t.up(press({clientX: 40}))).toBe(false)
    t.down(press())
    expect(t.up(press({button: 2}))).toBe(false)
    t.down(press({button: 2}))
    expect(t.up(press())).toBe(false)
    t.down(press())
    expect(t.up(press({pointerId: 2}))).toBe(false)
    t.down(press())
    expect(t.up(press({target: new EventTarget()}))).toBe(false)
  })

  it('needs a pointerdown first and only counts it once', () => {
    const t = createClickTracker()
    expect(t.up(press())).toBe(false)
    t.down(press())
    expect(t.up(press())).toBe(true)
    expect(t.up(press())).toBe(false)
  })
})

describe('setupSelectionSync clicking empty space', () => {
  function setup() {
    const canvas = document.createElement('canvas')
    canvas.getBoundingClientRect = () =>
      ({left: 0, top: 0, width: 100, height: 100}) as DOMRect
    const studio = {
      selection: [] as unknown[],
      setSelection: jest.fn(),
      onSelectionChange: jest.fn(() => () => {}),
    }
    const camera = new PerspectiveCamera()
    camera.position.set(0, 0, 5)
    camera.updateMatrixWorld(true)
    const sync = setupSelectionSync({
      studio: studio as never,
      renderer: {domElement: canvas} as never,
      getActiveScene: () => new Scene(),
      getCamera: () => camera,
      isOrbitMode: () => true,
    })
    const click = () => {
      for (const type of ['pointerdown', 'pointerup']) {
        const event = new Event(type, {bubbles: true}) as PointerEvent
        Object.assign(event, {
          clientX: 50,
          clientY: 50,
          button: 0,
          pointerId: 1,
        })
        canvas.dispatchEvent(event)
      }
    }
    return {studio, sync, click}
  }

  it('keeps the selection', () => {
    const {studio, sync, click} = setup()
    click()
    expect(studio.setSelection).not.toHaveBeenCalled()
    sync.dispose()
  })
})

describe('setInspectedObject', () => {
  it('keeps an unregistered object when the emptied selection is reported later', () => {
    let report: (selection: unknown[]) => void = () => {}
    const scene = new Scene()
    const object = new Object3D()
    scene.add(object)
    const sync = setupSelectionSync({
      studio: {
        selection: [],
        setSelection: jest.fn(),
        onSelectionChange: (callback: typeof report) => {
          report = callback
          return () => {}
        },
      } as never,
      renderer: {domElement: document.createElement('canvas')} as never,
      getActiveScene: () => scene,
      getCamera: () => new PerspectiveCamera(),
      isOrbitMode: () => true,
    })

    sync.setInspectedObject(object)
    report([])
    expect(sync.getInspectedObject()).toBe(object)

    // Something else picked in Studio replaces it.
    report([{type: 'Backstage_Sheet_PublicAPI'}])
    expect(sync.getInspectedObject()).toBe(null)
    sync.dispose()
  })
})

describe('several selected objects', () => {
  const sheetObject = (project: unknown = 'project') =>
    ({type: 'Backstage_SheetObject_PublicAPI', project}) as never

  function setup() {
    const scene = new Scene()
    const canvas = document.createElement('canvas')
    canvas.getBoundingClientRect = () =>
      ({left: 0, top: 0, width: 100, height: 100}) as DOMRect
    const camera = new PerspectiveCamera(50, 1)
    camera.position.set(0, 0, 5)
    camera.updateMatrixWorld(true)
    const add = (x: number, project?: unknown) => {
      const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
      mesh.position.x = x
      scene.add(mesh)
      mesh.updateMatrixWorld(true)
      const object = sheetObject(project)
      registerObjectLink(mesh, object)
      return {mesh, object}
    }
    const left = add(-1.5)
    const right = add(1.5)
    const studio = {
      selection: [] as unknown[],
      setSelection(next: unknown[]) {
        studio.selection = next
      },
      onSelectionChange: () => () => {},
    }
    const sync = setupSelectionSync({
      studio: studio as never,
      renderer: {domElement: canvas} as never,
      getActiveScene: () => scene,
      getCamera: () => camera,
      isOrbitMode: () => true,
    })
    const click = ({mesh}: typeof left, keys: object = {}) => {
      const at = mesh.position.clone().project(camera)
      for (const type of ['pointerdown', 'pointerup']) {
        const event = new Event(type, {bubbles: true})
        Object.assign(event, {
          clientX: (at.x + 1) * 50,
          clientY: (1 - at.y) * 50,
          button: 0,
          pointerId: 1,
          ...keys,
        })
        canvas.dispatchEvent(event)
      }
    }
    return {left, right, add, studio, sync, click, scene}
  }

  it('ctrl and shift click add and remove, with a box around each', () => {
    const {left, right, studio, sync, click} = setup()
    click(left)
    expect(sync.getBoxHelpers()).toHaveLength(1)

    click(right, {shiftKey: true})
    expect(studio.selection).toEqual([left.object, right.object])
    expect(sync.getBoxHelpers()).toHaveLength(2)
    expect(sync.getInspectedObject()).toBe(right.mesh)

    click(right, {ctrlKey: true})
    expect(studio.selection).toEqual([left.object])
    expect(sync.getBoxHelpers()).toHaveLength(1)
    expect(sync.getInspectedObject()).toBe(left.mesh)

    click(right)
    expect(studio.selection).toEqual([right.object])
    sync.dispose()
    expect(sync.getBoxHelpers()).toEqual([])
  })

  it('starts again with an object of another project', () => {
    const {left, add, studio, sync, click} = setup()
    const other = add(0, 'other project')
    studio.selection = [{type: 'Backstage_Sheet_PublicAPI'}]
    click(left, {metaKey: true})
    expect(studio.selection).toEqual([left.object])
    click(other, {metaKey: true})
    expect(studio.selection).toEqual([other.object])
    sync.dispose()
  })
})
