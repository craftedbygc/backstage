import {Mesh, MeshBasicMaterial, PlaneGeometry, Scene} from 'three'
import {
  createShaderErrorCollector,
  parseErrorLines,
  readShaderSources,
  sourceAroundErrors,
} from './shaderInspection'

describe('parseErrorLines / sourceAroundErrors', () => {
  it('reads GLSL error lines', () => {
    expect(
      parseErrorLines('ERROR: 0:12: x\nERROR: 0:40: y\nERROR: 0:12: z'),
    ).toEqual([12, 40])
    expect(parseErrorLines('no line info')).toEqual([])
  })

  it('shows the source around the first error, marking blamed lines', () => {
    const source = Array.from({length: 20}, (_, i) => `line ${i + 1}`).join(
      '\n',
    )
    const lines = sourceAroundErrors(source, [10])
    expect(lines.map((l) => l.number)).toEqual([7, 8, 9, 10, 11, 12, 13])
    expect(lines.filter((l) => l.error).map((l) => l.text)).toEqual(['line 10'])
    expect(sourceAroundErrors(source, [])).toEqual([])
    expect(sourceAroundErrors(source, [1])[0].number).toBe(1)
  })
})

function fakeWebGL(material: MeshBasicMaterial, program: object) {
  const gl = {
    COMPILE_STATUS: 1,
    LINK_STATUS: 2,
    getShaderParameter: (shader: {ok: boolean}) => shader.ok,
    getShaderInfoLog: (shader: {log: string}) => shader.log,
    getShaderSource: (shader: {source: string}) => shader.source,
    getProgramInfoLog: () => 'link failed',
    getProgramParameter: (p: {linked?: boolean}) => p.linked !== false,
    getError: () => 0,
  }
  const props = new Map<unknown, {currentProgram?: unknown}>()
  props.set(material, {
    currentProgram: {
      program,
      vertexShader: {ok: true, log: '', source: 'void main(){}'},
      fragmentShader: {ok: false, log: 'ERROR: 0:2: bad', source: 'a\nb\nc'},
    },
  })
  const renderer = {
    isWebGLRenderer: true,
    debug: {onShaderError: null as unknown},
    properties: {get: (m: unknown) => props.get(m) ?? {}},
    getContext: () => gl,
  }
  return {gl, renderer, props}
}

describe('createShaderErrorCollector', () => {
  const scene = new Scene()
  const material = new MeshBasicMaterial({name: 'Bad'})
  scene.add(new Mesh(new PlaneGeometry(), material))

  it('wraps the handler, records the failing stage and restores it', () => {
    const program = {}
    const {gl, renderer} = fakeWebGL(material, program)
    const previous = jest.fn()
    renderer.debug.onShaderError = previous
    const collector = createShaderErrorCollector(renderer as never, {
      getScene: () => scene,
    })
    const seen = jest.fn()
    collector.onError(seen)
    const handler = renderer.debug.onShaderError as Function
    expect(handler).not.toBe(previous)
    const fs = {ok: false, log: 'ERROR: 0:2: bad', source: 'a\nb\nc'}
    handler(gl, program, {ok: true, log: '', source: ''}, fs)
    expect(previous).toHaveBeenCalledTimes(1)
    expect(seen).toHaveBeenCalledTimes(1)
    const [error] = collector.getErrors()
    expect(error).toMatchObject({
      materialName: 'Bad',
      stage: 'fragment',
      errorLines: [2],
    })
    expect(error.context.find((l) => l.error)?.text).toBe('b')
    // Same failure again is not a second entry.
    handler(gl, program, {ok: true, log: '', source: ''}, fs)
    expect(collector.getErrors()).toHaveLength(1)
    collector.dispose()
    expect(renderer.debug.onShaderError).toBe(previous)
  })

  it('logs like three when nobody else handled it, and leaves a newer handler alone', () => {
    const program = {}
    const {gl, renderer} = fakeWebGL(material, program)
    const collector = createShaderErrorCollector(renderer as never, {
      getScene: () => scene,
    })
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    ;(renderer.debug.onShaderError as Function)(
      gl,
      program,
      {ok: true, log: ''},
      {ok: false, log: 'ERROR: 0:1: x', source: 'z'},
    )
    expect(log).toHaveBeenCalledTimes(1)
    log.mockRestore()
    const newer = jest.fn()
    renderer.debug.onShaderError = newer
    collector.dispose()
    expect(renderer.debug.onShaderError).toBe(newer)
  })

  it('drops an error once the material links a working program', () => {
    const program = {}
    const {gl, renderer, props} = fakeWebGL(material, program)
    const collector = createShaderErrorCollector(renderer as never, {
      getScene: () => scene,
    })
    jest.spyOn(console, 'error').mockImplementation(() => {})
    ;(renderer.debug.onShaderError as Function)(
      gl,
      program,
      {ok: true, log: ''},
      {ok: false, log: 'ERROR: 0:1: x', source: 'z'},
    )
    expect(collector.getErrors()).toHaveLength(1)
    props.set(material, {currentProgram: {program: {}}})
    expect(collector.getErrors()).toHaveLength(0)
    jest.restoreAllMocks()
  })

  it('does nothing for renderers without onShaderError', () => {
    const renderer = {isWebGPURenderer: true}
    const collector = createShaderErrorCollector(renderer as never, {
      getScene: () => scene,
    })
    expect(collector.getErrors()).toEqual([])
    collector.dispose()
  })
})

describe('readShaderSources', () => {
  const object = new Mesh(new PlaneGeometry(), new MeshBasicMaterial())
  const context = {object, scene: new Scene(), camera: null}

  it('reads WebGL source from the linked program, or says it is not compiled', async () => {
    const material = object.material as MeshBasicMaterial
    const {renderer, props} = fakeWebGL(material, {})
    expect(
      await readShaderSources(renderer as never, material, context),
    ).toEqual({
      status: 'ok',
      vertex: 'void main(){}',
      fragment: 'a\nb\nc',
      language: 'glsl',
    })
    props.clear()
    expect(
      await readShaderSources(renderer as never, material, context),
    ).toEqual({
      status: 'not-compiled',
    })
  })

  it('asks WebGPURenderer for source and needs a camera', async () => {
    const material = object.material as MeshBasicMaterial
    const getShaderAsync = jest.fn(async () => ({
      vertexShader: 'wgsl v',
      fragmentShader: 'wgsl f',
    }))
    const renderer = {debug: {getShaderAsync}, backend: {isWebGPUBackend: true}}
    expect(
      (await readShaderSources(renderer as never, material, context)).status,
    ).toBe('unavailable')
    const camera = {} as never
    expect(
      await readShaderSources(renderer as never, material, {
        ...context,
        camera,
      }),
    ).toEqual({
      status: 'ok',
      vertex: 'wgsl v',
      fragment: 'wgsl f',
      language: 'wgsl',
    })
    expect(getShaderAsync).toHaveBeenCalledWith(context.scene, camera, object)
  })

  it('never throws', async () => {
    const material = object.material as MeshBasicMaterial
    const renderer = {
      debug: {
        getShaderAsync: async () => {
          throw new Error('boom')
        },
      },
    }
    expect(
      await readShaderSources(renderer as never, material, {
        ...context,
        camera: {} as never,
      }),
    ).toEqual({status: 'unavailable', message: 'boom'})
  })
})
