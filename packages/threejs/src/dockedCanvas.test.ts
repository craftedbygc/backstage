/*
 * @jest-environment jsdom
 */
import {PerspectiveCamera} from 'three'
import {setupDockedCanvas} from './dockedCanvas'

function setup(rendererSize: [number, number] = [1000, 800]) {
  const canvas = document.createElement('canvas')
  const overlay = document.createElement('div')
  const renderer = {
    domElement: canvas,
    getSize: jest.fn((target: {set(x: number, y: number): void}) =>
      target.set(rendererSize[0], rendererSize[1]),
    ),
    setSize: jest.fn(),
  }
  const camera = new PerspectiveCamera()
  const onViewportResize = jest.fn()
  const disposeFit = jest.fn()
  let onResize: ((size: {width: number; height: number}) => void) | undefined
  const fitDockedCanvas = jest.fn((_c: HTMLCanvasElement, options) => {
    onResize = options?.onResize
    return disposeFit
  })
  const dispose = setupDockedCanvas({
    studio: {ui: {fitDockedCanvas}},
    renderer: renderer as never,
    getCameras: () => [camera],
    controlsElement: overlay,
    onViewportResize,
  })
  return {
    canvas,
    overlay,
    renderer,
    camera,
    onViewportResize,
    disposeFit,
    fitDockedCanvas,
    dispose,
    resize: (size: {width: number; height: number}) => onResize!(size),
  }
}

describe('setupDockedCanvas', () => {
  it('asks Studio to fit the renderer canvas and the controls element', () => {
    const {fitDockedCanvas, canvas, overlay} = setup()
    expect(fitDockedCanvas).toHaveBeenCalledWith(
      canvas,
      expect.objectContaining({overlay}),
    )
  })

  it('resizes the renderer, perspective cameras and callback', () => {
    const {renderer, camera, onViewportResize, resize} = setup()
    resize({width: 600, height: 700})
    expect(renderer.setSize).toHaveBeenCalledWith(600, 700, false)
    expect(camera.aspect).toBeCloseTo(600 / 700)
    expect(onViewportResize).toHaveBeenCalledWith({width: 600, height: 700})
  })

  it('leaves the renderer alone when the app already handled the size', () => {
    const {renderer, onViewportResize, resize} = setup([600, 700])
    resize({width: 600, height: 700})
    expect(renderer.setSize).not.toHaveBeenCalled()
    expect(onViewportResize).not.toHaveBeenCalled()
  })

  it('tolerates 1px of difference', () => {
    const {renderer, resize} = setup([601, 699])
    resize({width: 600, height: 700})
    expect(renderer.setSize).not.toHaveBeenCalled()
  })

  it('returns the Studio disposer', () => {
    const {dispose, disposeFit} = setup()
    dispose()
    expect(disposeFit).toHaveBeenCalledTimes(1)
  })

  it('does nothing on a Studio without fitDockedCanvas', () => {
    const dispose = setupDockedCanvas({
      studio: {ui: {}},
      renderer: {domElement: document.createElement('canvas')} as never,
      getCameras: () => [],
    })
    expect(() => dispose()).not.toThrow()
  })
})
