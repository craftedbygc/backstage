import type {ISheet} from '@unseenco/backstage'
import {DataTexture, DataUtils, Scene, Texture} from 'three'
import {applyEnvironmentFile} from './environmentMap'
import {hdrFile, loadHdr} from './hdrFile'
import {toPreview} from './hdrPreview'

/** Files load when the test says so. */
const mockLoads = new Map<
  string,
  {resolve: (texture: unknown) => void; reject: (error: Error) => void}
>()
jest.mock('three/examples/jsm/loaders/HDRLoader.js', () => ({
  HDRLoader: class {
    loadAsync = (url: string) =>
      new Promise((resolve, reject) => mockLoads.set(url, {resolve, reject}))
  },
}))

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

const project = {
  ready: Promise.resolve(),
  getAssetUrl: ({id}: {id?: string}) => (id ? `/files/${id}` : undefined),
} as unknown as ISheet['project']

function setup() {
  const scene = new Scene()
  const original = new Texture()
  scene.environment = original
  const pick = (id: string) =>
    applyEnvironmentFile(scene, {type: 'file', id}, project)
  const load = async (id: string) => {
    await flush()
    const texture = new DataTexture()
    const dispose = jest.spyOn(texture, 'dispose')
    mockLoads.get(`/files/${id}`)!.resolve(texture)
    await flush()
    return {texture, dispose}
  }
  return {scene, original, pick, load}
}

test('a file replaces the environment, and clearing it brings that back', async () => {
  const {scene, original, pick, load} = setup()
  void pick('')
  expect(scene.environment).toBe(original)

  void pick('a.hdr')
  expect(scene.environment).toBe(original)
  const a = await load('a.hdr')
  expect(scene.environment).toBe(a.texture)

  void pick('b.hdr')
  const b = await load('b.hdr')
  expect(scene.environment).toBe(b.texture)
  expect(a.dispose).toHaveBeenCalledTimes(1)

  await pick('')
  expect(scene.environment).toBe(original)
  expect(b.dispose).toHaveBeenCalledTimes(1)
})

test('only the last file picked is used', async () => {
  const {scene, pick, load} = setup()
  void pick('slow.hdr')
  await flush()
  void pick('fast.hdr')
  const fast = await load('fast.hdr')
  const slow = await load('slow.hdr')
  expect(scene.environment).toBe(fast.texture)
  expect(slow.dispose).toHaveBeenCalled()
})

test('an environment the app sets later is left alone', async () => {
  const {scene, pick, load} = setup()
  void pick('a.hdr')
  await load('a.hdr')
  const other = new Texture()
  scene.environment = other
  await pick('')
  expect(scene.environment).toBe(other)
})

test('a file that cannot be read leaves the environment of the app', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  const {scene, original, pick} = setup()
  void pick('broken.hdr')
  await flush()
  mockLoads.get('/files/broken.hdr')!.reject(new Error('Bad file'))
  await flush()
  expect(scene.environment).toBe(original)
  expect(error.mock.calls[0][0]).toMatch(/"broken\.hdr"/)
  error.mockRestore()
})

test('hdrFile() is a file prop without keyframes', async () => {
  expect(hdrFile('a.hdr', {label: 'Sky'})).toMatchObject({
    type: 'file',
    label: 'Sky',
    accept: ['.hdr'],
    default: {type: 'file', id: 'a.hdr'},
    custom: {name: 'threejs/hdr', keyframes: false},
  })
  const loading = loadHdr('/x.hdr')
  await flush()
  mockLoads.get('/x.hdr')!.resolve(new DataTexture())
  expect((await loading).mapping).toBe(303) // equirectangular
})

test('the preview fits light brighter than white in 8 bits', () => {
  const half = (n: number) => DataUtils.toHalfFloat(n)
  const data = [0, 1, 100, 1, 0, 0, 0, 1].map(half)
  const {data: out} = toPreview({width: 2, height: 1, data}, 2, 1)
  expect(out[0]).toBe(0)
  expect(out[1]).toBeGreaterThan(150)
  expect(out[2]).toBeGreaterThan(out[1])
  expect(out[2]).toBeLessThan(255)
  expect([out[3], out[7]]).toEqual([255, 255])
})
