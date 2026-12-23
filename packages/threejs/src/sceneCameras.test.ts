import {OrthographicCamera, PerspectiveCamera} from 'three'
import {
  buildSceneCameraList,
  findCameraIndex,
  normalizeCameraList,
  normalizeSceneCameras,
} from './sceneCameras'

describe('normalizeSceneCameras', () => {
  it('puts the default first, dedupes and names cameras', () => {
    const main = new PerspectiveCamera()
    const top = new OrthographicCamera()
    const named = new PerspectiveCamera()
    named.name = 'Side'
    const list = normalizeSceneCameras(main, [
      top,
      {name: 'Main view', camera: main},
      named,
      {camera: top},
    ])
    expect(list.map((c) => c.name)).toEqual(['Main view', 'Camera', 'Side'])
    expect(list.map((c) => c.camera)).toEqual([main, top, named])
  })

  it('numbers unnamed cameras and avoids duplicate names', () => {
    const a = new PerspectiveCamera()
    const b = new PerspectiveCamera()
    const c = new PerspectiveCamera()
    const list = normalizeSceneCameras(a, [b, {name: 'Camera', camera: c}])
    expect(new Set(list.map((x) => x.name)).size).toBe(3)
    expect(list[2].name).toBe('Camera')
    expect(list[0].name).toBe('Camera 2')
  })

  it('works with only the default camera', () => {
    const list = normalizeSceneCameras(new PerspectiveCamera())
    expect(list).toHaveLength(1)
    expect(list[0].name).toBe('Camera')
  })

  it('finds cameras by name, index and instance', () => {
    const a = new PerspectiveCamera()
    const b = new PerspectiveCamera()
    const list = normalizeSceneCameras(a, [{name: 'B', camera: b}])
    expect(findCameraIndex(list, 'B')).toBe(1)
    expect(findCameraIndex(list, 0)).toBe(0)
    expect(findCameraIndex(list, b)).toBe(1)
    expect(findCameraIndex(list, 5)).toBe(-1)
    expect(findCameraIndex(list, 0.5)).toBe(-1)
    expect(findCameraIndex(list, 'nope')).toBe(-1)
  })
})

describe('normalizeCameraList', () => {
  it('accepts a plain list, deduping and naming', () => {
    const a = new PerspectiveCamera()
    const b = new PerspectiveCamera()
    const list = normalizeCameraList([
      a,
      {name: 'B', camera: b},
      {name: 'A', camera: a},
    ])
    expect(list.map((c) => c.name)).toEqual(['A', 'B'])
    expect(normalizeCameraList([])).toEqual([])
  })

  it('never hands out reserved names', () => {
    const list = normalizeCameraList(
      [{name: 'Timeline', camera: new PerspectiveCamera()}],
      ['Timeline'],
    )
    expect(list[0].name).toBe('Camera')
  })
})

describe('buildSceneCameraList', () => {
  const makeSwitcher = (cameras: ReturnType<typeof normalizeCameraList>) => {
    let current = cameras[0]
    return {
      cameras,
      getCamera: () => current.camera,
      onChange: () => () => {},
      cut: (index: number) => {
        current = cameras[index]
      },
    }
  }

  it('without a switcher is the normal list', () => {
    const main = new PerspectiveCamera()
    expect(buildSceneCameraList({camera: main}).map((c) => c.camera)).toEqual([
      main,
    ])
    expect(() => buildSceneCameraList({})).toThrow(/camera/)
  })

  it('puts a Timeline entry first that follows the switcher', () => {
    const wide = new PerspectiveCamera()
    const close = new PerspectiveCamera()
    const extra = new PerspectiveCamera()
    const switcher = makeSwitcher(
      normalizeCameraList([
        {name: 'Wide', camera: wide},
        {name: 'Close', camera: close},
      ]),
    )
    const list = buildSceneCameraList({
      cameraSwitcher: switcher,
      cameras: [{name: 'Debug', camera: extra}, close],
    })
    expect(list.map((c) => c.name)).toEqual([
      'Timeline',
      'Wide',
      'Close',
      'Debug',
    ])
    expect(list[0].camera).toBe(wide)
    switcher.cut(1)
    expect(list[0].camera).toBe(close)
    expect(findCameraIndex(list, extra)).toBe(3)
  })

  it('keeps a given default camera after the switcher cameras without duplicating', () => {
    const a = new PerspectiveCamera()
    const switcher = makeSwitcher(normalizeCameraList([{name: 'A', camera: a}]))
    const list = buildSceneCameraList({camera: a, cameraSwitcher: switcher})
    expect(list.map((c) => c.name)).toEqual(['Timeline', 'A'])
  })
})
