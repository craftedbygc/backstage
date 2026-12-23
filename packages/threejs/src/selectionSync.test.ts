/*
 * @jest-environment jsdom
 */
import {Object3D, PerspectiveCamera, Scene} from 'three'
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
