/*
 * @jest-environment jsdom
 */
import {BoxGeometry, Mesh, PerspectiveCamera, Scene} from 'three'
import {setupCameraDrag} from './cameraDrag'
import type {CameraDragMode} from './cameraDrag'

let stop: (() => void) | undefined
afterEach(() => stop?.())

function setup(mode: CameraDragMode = 'move') {
  const element = document.createElement('canvas')
  element.getBoundingClientRect = () =>
    ({left: 0, top: 0, width: 200, height: 100}) as DOMRect
  const camera = new PerspectiveCamera(90, 2)
  camera.updateMatrixWorld()
  const scene = new Scene()
  // Its front is 10 units away, where the view is 20 high
  const box = new Mesh(new BoxGeometry(2, 2, 2))
  box.position.z = -11
  scene.add(box)
  scene.updateMatrixWorld(true)
  const edit = {
    usualDepth: 5,
    moveBy: jest.fn(),
    aimBy: jest.fn(),
    end: jest.fn(),
  }
  const startEdit = jest.fn(() => edit)
  const drag = setupCameraDrag({
    element,
    picture: element,
    getScene: () => scene,
    getCamera: () => camera,
    getMode: () => mode,
    startEdit,
  })
  stop = drag.dispose
  const send = (
    type: string,
    x: number,
    y: number,
    init: MouseEventInit = {},
  ) =>
    element.dispatchEvent(
      Object.assign(
        new MouseEvent(type, {
          clientX: x,
          clientY: y,
          cancelable: true,
          ...init,
        }),
        {pointerId: 1},
      ),
    )
  return {edit, startEdit, send, element}
}

it('holds what is under the pointer while it moves', () => {
  const {send, edit} = setup()
  send('pointerdown', 100, 50)
  send('pointermove', 110, 45)
  const [x, y, z] = edit.moveBy.mock.lastCall!
  expect([x, y, z].map((v) => Number(v.toFixed(6)))).toEqual([-2, -1, 0])
  send('pointerup', 110, 45)
  expect(edit.end).toHaveBeenCalledWith(true)
  send('pointermove', 150, 45)
  expect(edit.moveBy).toHaveBeenCalledTimes(1)
})

it('swaps moving and turning with Shift', () => {
  const {send, edit} = setup()
  send('pointerdown', 100, 50, {shiftKey: true})
  send('pointermove', 150, 50)
  expect(edit.moveBy).not.toHaveBeenCalled()
  // Half of the height is 45 degrees
  expect(edit.aimBy.mock.lastCall![0]).toBeCloseTo(-Math.PI / 4)
})

it('is cancelled by Escape', () => {
  const {send, edit} = setup('aim')
  send('pointerdown', 100, 50)
  send('pointermove', 120, 50)
  window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))
  expect(edit.end.mock.calls).toEqual([[false]])
  send('pointerup', 120, 50)
  expect(edit.end).toHaveBeenCalledTimes(1)
})

it('makes one edit of a turn of the wheel', () => {
  jest.useFakeTimers()
  const {element, edit, startEdit} = setup()
  const turn = () => {
    const event = new WheelEvent('wheel', {
      deltaY: -100,
      clientX: 100,
      clientY: 50,
      cancelable: true,
    })
    element.dispatchEvent(event)
    return event
  }
  expect(turn().defaultPrevented).toBe(true)
  turn()
  expect(startEdit).toHaveBeenCalledTimes(1)
  expect(edit.moveBy.mock.lastCall![2]).toBeCloseTo(-1.6)
  expect(edit.end).not.toHaveBeenCalled()
  jest.runAllTimers()
  expect(edit.end.mock.calls).toEqual([[true]])
  jest.useRealTimers()
})

it('leaves the pointer and the wheel alone while it is off', () => {
  const {send, element, startEdit} = setup('off')
  send('pointerdown', 100, 50)
  const wheel = new WheelEvent('wheel', {deltaY: 100, cancelable: true})
  element.dispatchEvent(wheel)
  expect(wheel.defaultPrevented).toBe(false)
  expect(startEdit).not.toHaveBeenCalled()
})
