/*
 * @jest-environment jsdom
 */
import {OrthographicCamera, PerspectiveCamera, Scene, Vector3} from 'three'
import type {Camera} from 'three'
import type {IPane} from '@unseenco/backstage/studio'
import {createCameraViewPane, cropToAspect, fitInside} from './cameraViewPane'
import type {CameraViewDeps, CameraViewState} from './cameraViewPane'
import {registerObjectLink, unregisterObjectLink} from './objectRegistry'

const drawImage = jest.fn()
let now = 0

beforeEach(() => {
  now = 0
  jest.useFakeTimers()
  jest.spyOn(performance, 'now').mockImplementation(() => now)
  jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({drawImage, clearRect: jest.fn()} as never)
  // jsdom has no layout
  for (const key of ['offsetWidth', 'offsetHeight'] as const) {
    jest.spyOn(HTMLElement.prototype, key, 'get').mockReturnValue(200)
  }
  drawImage.mockClear()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

function setup(overrides: Partial<CameraViewDeps> = {}) {
  const main = new PerspectiveCamera()
  const top = new PerspectiveCamera()
  const domElement = document.createElement('canvas')
  let target: unknown = null
  const renderer = {
    domElement,
    render: jest.fn(),
    getRenderTarget: () => target,
    setRenderTarget: (next: unknown) => {
      target = next
    },
  }
  const log: string[] = []
  const view = createCameraViewPane({
    studio: {} as never,
    renderer: renderer as never,
    getScene: () => new Scene(),
    getCameras: () => [
      {name: 'Main', camera: main},
      {name: 'Top', camera: top},
    ],
    getActiveCamera: () => main,
    isSceneView: () => false,
    asVisitorsSeeIt(draw) {
      log.push('hide helpers')
      draw()
      log.push('show helpers')
    },
    ...overrides,
  })

  const node = document.createElement('div')
  const pane = {
    state: {camera: ''},
    setState(partial: Partial<CameraViewState>) {
      this.state = {...this.state, ...partial}
    },
  }
  const open = () =>
    view.definition.mount({
      paneId: 'view',
      node,
      pane: pane as unknown as IPane<CameraViewState>,
    } as never) as () => void
  const drawAs = jest.fn((camera: Camera) => {
    log.push(camera === main ? 'main' : 'top')
  })
  /** One frame of a page that draws through `render()`. */
  const frame = () => {
    now += 1000 / 30
    view.update()
    return view.render(() => log.push('page'), drawAs)
  }
  return {view, node, pane, open, drawAs, frame, log, renderer, main, top}
}

it('draws the frame with the scene camera and without helpers, then the page', () => {
  const {open, frame, log, renderer} = setup()
  open()
  frame()
  log.length = 0
  frame()
  expect(log).toEqual(['hide helpers', 'main', 'show helpers', 'page'])
  expect(drawImage.mock.lastCall![0]).toBe(renderer.domElement)
})

it('lets nodes that work once per frame work again for the page', () => {
  const {open, frame, view, drawAs, renderer} = setup()
  const nodeFrame = {frameId: 5}
  Object.assign(renderer, {_initialized: true, _nodes: {nodeFrame}})
  open()
  frame()
  const seen: number[] = []
  drawAs.mockImplementation(() => void seen.push(nodeFrame.frameId))
  now += 1000 / 30
  view.render(() => seen.push(nodeFrame.frameId), drawAs)
  expect(seen).toHaveLength(2)
  expect(seen[1]).not.toBe(seen[0])
})

it('draws nothing extra while it is closed', () => {
  const {open, frame, log, renderer} = setup()
  frame()
  const close = open()
  close()
  log.length = 0
  frame()
  frame()
  expect(log).toEqual(['page', 'page'])
  expect(renderer.render).not.toHaveBeenCalled()
})

it('leaves out frames on fast displays', () => {
  const {view, open, frame, drawAs} = setup()
  open()
  frame()
  drawAs.mockClear()
  now += 8
  view.render(() => {}, drawAs)
  expect(drawAs).not.toHaveBeenCalled()
})

it('copies the page when that shows the same camera', () => {
  const {open, frame, drawAs, log} = setup({isSceneView: () => true})
  open()
  frame()
  log.length = 0
  drawImage.mockClear()
  frame()
  expect(log).toEqual(['page'])
  expect(drawAs).not.toHaveBeenCalled()
  expect(drawImage).toHaveBeenCalledTimes(1)
})

it('shows the camera that is chosen, and remembers it', () => {
  const {node, pane, open, frame, log} = setup()
  open()
  frame()
  const select = node.querySelector('select')!
  expect(Array.from(select.options).map((o) => o.text)).toEqual([
    'Active camera',
    'Main',
    'Top',
  ])
  select.value = 'Top'
  select.dispatchEvent(new Event('change'))
  expect(pane.state.camera).toBe('Top')
  log.length = 0
  frame()
  expect(log).toContain('top')
})

it('draws the scene itself when the page does not use render()', () => {
  const {view, open, renderer, main} = setup()
  const target = {}
  renderer.setRenderTarget(target)
  open()
  for (let i = 0; i < 2; i++) {
    now += 1000 / 30
    view.update()
    // A pass of a composer, which has a target
    view.render(
      () => {},
      () => {
        throw new Error('not a picture of its own')
      },
    )
  }
  expect(renderer.render).toHaveBeenCalledTimes(2)
  expect(renderer.render.mock.lastCall![1]).toBe(main)
  expect(renderer.getRenderTarget()).toBe(target)
})

it('says that nothing is drawn when the page never calls update()', () => {
  const {node, open, frame} = setup()
  open()
  const empty = node.querySelector<HTMLElement>('.bs3-view-empty')!
  expect(empty.hidden).toBe(true)
  jest.advanceTimersByTime(2000)
  expect(empty.hidden).toBe(false)
  frame()
  expect(empty.hidden).toBe(true)
})

it('fits a picture in a box', () => {
  expect(fitInside(2, {width: 100, height: 100})).toEqual({
    width: 100,
    height: 50,
  })
  expect(fitInside(0.5, {width: 100, height: 100})).toEqual({
    width: 50,
    height: 100,
  })
})

it('takes the middle of the canvas, or zooms out, for another shape', () => {
  const canvas = {width: 400, height: 200}
  expect(cropToAspect(canvas, 1)).toEqual({
    zoom: 1,
    crop: {x: 100, y: 0, width: 200, height: 200},
  })
  expect(cropToAspect(canvas, 2)).toEqual({
    zoom: 1,
    crop: {x: 0, y: 0, width: 400, height: 200},
  })
  expect(cropToAspect(canvas, 4)).toEqual({
    zoom: 0.5,
    crop: {x: 0, y: 50, width: 400, height: 100},
  })
})

/** Sizes the pane's stage, then opens it. */
function setStage(width: number, height: number) {
  jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width)
  jest
    .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    .mockReturnValue(height)
}

it.each([
  ['a perspective', () => new PerspectiveCamera(50, 2)],
  ['an orthographic', () => new OrthographicCamera(-4, 4, 2, -2)],
])(
  'shows %s camera as a canvas of the pane would, and puts it back',
  (_, create) => {
    // The canvas is 300 by 150, and the pane twice as wide for its height
    setStage(400, 100)
    const camera = create()
    camera.updateProjectionMatrix()
    // Off the middle of the lens, as for a layout beside a sidebar
    camera.setViewOffset(300, 150, 60, 30, 300, 150)
    const before = camera.clone()
    const {open, frame, drawAs, node} = setup({
      getCameras: () => [{name: 'Main', camera}],
      getActiveCamera: () => camera,
      isSceneView: () => true,
    })
    open()
    const point = new Vector3(1, 1, -10)
    const onCanvas = (of: Camera) =>
      point.clone().applyMatrix4(of.projectionMatrix)
    const drawn: Vector3[] = []
    drawAs.mockImplementation(() => {
      drawn.push(onCanvas(camera))
      // As an effect that jitters the camera does
      camera.updateProjectionMatrix()
      drawn.push(onCanvas(camera))
    })
    // The first is drawn in update(), before render() was ever called
    frame()
    frame()
    // Half the size about the middle of the canvas, of which the middle half is
    // kept: as high in the picture as on the canvas
    for (const at of drawn) {
      expect(at.x).toBeCloseTo(onCanvas(before).x / 2)
      expect(at.y).toBeCloseTo(onCanvas(before).y / 2)
    }
    expect(drawn).toHaveLength(2)
    expect(drawImage.mock.lastCall!.slice(1, 5)).toEqual([0, 37.5, 300, 75])
    expect(node.querySelector('canvas')!.style.width).toBe('400px')

    expect(camera.zoom).toBe(before.zoom)
    expect((camera as PerspectiveCamera).aspect).toBe(
      (before as PerspectiveCamera).aspect,
    )
    expect(Object.keys(camera)).not.toContain('updateProjectionMatrix')
    expect(camera.view).toEqual(before.view)
    expect(camera.projectionMatrix).toEqual(before.projectionMatrix)
    expect(camera.projectionMatrixInverse).toEqual(
      before.projectionMatrixInverse,
    )
  },
)

it('crops the frame of the page for a narrower pane', () => {
  setStage(100, 100)
  const {open, frame, drawAs, node} = setup({isSceneView: () => true})
  open()
  frame()
  frame()
  expect(drawAs).not.toHaveBeenCalled()
  expect(drawImage.mock.lastCall!.slice(1, 5)).toEqual([75, 0, 150, 150])
  expect(node.querySelector('canvas')!.style.width).toBe('100px')
})

it('keeps a shape in a pane that is a sliver', () => {
  setStage(400, 40)
  const {open, frame, node} = setup()
  open()
  frame()
  const {style} = node.querySelector('canvas')!
  expect([style.width, style.height]).toEqual(['160px', '40px'])
})

it('draws nothing for a pane with next to no room', () => {
  setStage(215, 2)
  const {open, frame, drawAs} = setup()
  open()
  frame()
  frame()
  expect(drawAs).not.toHaveBeenCalled()
  expect(drawImage).not.toHaveBeenCalled()
})

it('can show the shape of the page instead', () => {
  const {open, frame, node, pane} = setup({isSceneView: () => true})
  open()
  const button = Array.from(node.querySelectorAll('button'))[2]
  button.click()
  expect(pane.state).toMatchObject({shape: 'page'})
  expect(button.getAttribute('aria-pressed')).toBe('true')
  frame()
  frame()
  const {style} = node.querySelector('canvas')!
  expect([style.width, style.height]).toEqual(['200px', '100px'])
  expect(drawImage.mock.lastCall!.slice(1, 5)).toEqual([0, 0, 300, 150])
})

it('has Move and Aim for a camera that Backstage has the props of', () => {
  const {open, frame, node, pane, main} = setup()
  open()
  const [move, aim] = Array.from(node.querySelectorAll('button'))
  frame()
  expect([move.disabled, aim.disabled]).toEqual([true, true])
  expect(move.title).toContain('autoAddCamera')

  const sheetObject = {
    address: {projectId: 'p', sheetId: 's', sheetInstanceId: 'd'},
    sheet: {address: {projectId: 'p', sheetId: 's', sheetInstanceId: 'd'}},
    value: {transform: {position: {x: 0, y: 0, z: 0}}},
  } as never
  registerObjectLink(main, sheetObject)
  frame()
  expect([move.disabled, aim.disabled]).toEqual([false, true])

  move.click()
  expect(pane.state).toMatchObject({drag: 'move'})
  expect(move.getAttribute('aria-pressed')).toBe('true')
  const canvas = node.querySelector('canvas')!
  expect(canvas.hasAttribute('data-drag')).toBe(true)
  move.click()
  expect(pane.state).toMatchObject({drag: 'off'})
  expect(canvas.hasAttribute('data-drag')).toBe(false)
  unregisterObjectLink(main, sheetObject)
})
