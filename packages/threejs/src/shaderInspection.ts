import type {Camera, Material, Object3D, Scene} from 'three'
import type {ThreejsRenderer} from './types'

// Reads compiled shader source and captures shader compile errors for the
// scene inspector. Duck-typed: no `three/webgpu`, no `instanceof`.

type Loose = Record<string, any>

const asLoose = (value: unknown): Loose => value as Loose

// ---------------------------------------------------------------------------
// Source
// ---------------------------------------------------------------------------

export type ShaderSources =
  | {
      status: 'ok'
      vertex: string
      fragment: string
      language: 'glsl' | 'wgsl'
    }
  | {status: 'not-compiled'}
  | {status: 'unavailable'; message: string}

export type ShaderSourceContext = {
  object: Object3D
  scene: Scene
  camera: Camera | null | undefined
}

/**
 * The compiled source of `material`. WebGLRenderer: from the program three
 * linked (only once the material has been drawn). WebGPURenderer: asks the
 * renderer to build it (`debug.getShaderAsync`, WGSL, or GLSL when it fell
 * back to WebGL 2); that needs a camera and a single material per object.
 */
export async function readShaderSources(
  renderer: ThreejsRenderer,
  material: Material,
  context: ShaderSourceContext,
): Promise<ShaderSources> {
  const r = asLoose(renderer)
  try {
    if (r.isWebGLRenderer === true) {
      const program = r.properties?.get(material)?.currentProgram
      const gl = r.getContext?.() as Loose | undefined
      if (!program || !gl || !program.vertexShader || !program.fragmentShader) {
        return {status: 'not-compiled'}
      }
      return {
        status: 'ok',
        vertex: String(gl.getShaderSource(program.vertexShader) ?? ''),
        fragment: String(gl.getShaderSource(program.fragmentShader) ?? ''),
        language: 'glsl',
      }
    }
    const getShaderAsync = r.debug?.getShaderAsync
    if (typeof getShaderAsync !== 'function') {
      return {
        status: 'unavailable',
        message: 'This renderer can’t report its shader source.',
      }
    }
    if (!context.camera) {
      return {status: 'unavailable', message: 'No camera to compile with.'}
    }
    if (asLoose(context.object).material !== material) {
      return {
        status: 'unavailable',
        message:
          'Shader source for multi-material meshes isn’t available here.',
      }
    }
    const result = (await getShaderAsync.call(
      r.debug,
      context.scene,
      context.camera,
      context.object,
    )) as {vertexShader?: string; fragmentShader?: string} | undefined
    if (!result || (!result.vertexShader && !result.fragmentShader)) {
      return {status: 'not-compiled'}
    }
    return {
      status: 'ok',
      vertex: result.vertexShader ?? '',
      fragment: result.fragmentShader ?? '',
      language: r.backend?.isWebGPUBackend === true ? 'wgsl' : 'glsl',
    }
  } catch (error) {
    return {
      status: 'unavailable',
      message: error instanceof Error ? error.message : String(error),
    }
  }
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type ShaderStage = 'vertex' | 'fragment' | 'program'

export type ErrorSourceLine = {number: number; text: string; error: boolean}

export type ShaderError = {
  id: number
  materialName: string
  materialType: string
  materialUuid: string
  stage: ShaderStage
  log: string
  /** 1-based lines the log blames. */
  errorLines: number[]
  /** The source around the first blamed line. */
  context: ErrorSourceLine[]
}

/** Line numbers from GLSL info logs (`ERROR: 0:42: …`). */
export function parseErrorLines(log: string): number[] {
  const lines: number[] = []
  for (const match of log.matchAll(/ERROR:\s*\d+:(\d+)/g)) {
    const line = Number(match[1])
    if (line > 0 && !lines.includes(line)) lines.push(line)
  }
  return lines
}

/** `radius` lines either side of the first blamed line. */
export function sourceAroundErrors(
  source: string,
  errorLines: readonly number[],
  radius = 3,
): ErrorSourceLine[] {
  if (!errorLines.length) return []
  const all = source.split('\n')
  const first = errorLines[0]
  const from = Math.max(1, first - radius)
  const to = Math.min(all.length, first + radius)
  const out: ErrorSourceLine[] = []
  for (let n = from; n <= to; n++) {
    out.push({number: n, text: all[n - 1] ?? '', error: errorLines.includes(n)})
  }
  return out
}

const MAX_ERRORS = 50

export type ShaderErrorCollector = {
  getErrors(): ShaderError[]
  /** Called for each new error. Returns an unsubscribe. */
  onError(listener: (error: ShaderError) => void): () => void
  dispose(): void
}

type StoredError = ShaderError & {program: unknown; material: Material | null}

type ShaderErrorHandler = (
  gl: Loose,
  program: unknown,
  vertexShader: unknown,
  fragmentShader: unknown,
) => void

/**
 * Wraps `renderer.debug.onShaderError` (WebGLRenderer) to remember compile
 * and link failures. Any handler already there still runs; without one the
 * error is logged the way three logs it. WebGPURenderer reports pipeline
 * failures only through `console.error`, so nothing is captured there.
 */
export function createShaderErrorCollector(
  renderer: ThreejsRenderer,
  options: {getScene: () => Object3D | null},
): ShaderErrorCollector {
  const r = asLoose(renderer)
  const debug = r.debug as Loose | undefined
  const stored: StoredError[] = []
  const listeners = new Set<(error: ShaderError) => void>()
  let nextId = 1
  let ours: ShaderErrorHandler | null = null
  let previous: ShaderErrorHandler | null | undefined

  const findMaterial = (program: unknown): Material | null => {
    const scene = options.getScene()
    if (!scene || !r.properties) return null
    let found: Material | null = null
    scene.traverse((object) => {
      if (found) return
      const material = asLoose(object).material as
        Material | Material[] | undefined
      const list = Array.isArray(material)
        ? material
        : material
          ? [material]
          : []
      for (const m of list) {
        if (r.properties.get(m)?.currentProgram?.program === program) {
          found = m
          return
        }
      }
    })
    return found
  }

  const stageLog = (gl: Loose, shader: unknown) => {
    const ok = gl.getShaderParameter(shader, gl.COMPILE_STATUS)
    const log = String(gl.getShaderInfoLog(shader) ?? '').trim()
    return {ok: ok !== false, log}
  }

  const record = (
    gl: Loose,
    program: unknown,
    vertexShader: unknown,
    fragmentShader: unknown,
  ) => {
    const material = findMaterial(program)
    const base = {
      materialName: material?.name ?? '',
      materialType: material?.type ?? 'Unknown material',
      materialUuid: material?.uuid ?? '',
    }
    const stages: {stage: ShaderStage; shader: unknown | null; log: string}[] =
      []
    for (const [stage, shader] of [
      ['vertex', vertexShader],
      ['fragment', fragmentShader],
    ] as const) {
      const {ok, log} = stageLog(gl, shader)
      if (!ok) stages.push({stage, shader, log})
    }
    if (!stages.length) {
      stages.push({
        stage: 'program',
        shader: null,
        log: String(gl.getProgramInfoLog(program) ?? '').trim(),
      })
    }
    for (const {stage, shader, log} of stages) {
      if (
        stored.some(
          (e) => e.program === program && e.stage === stage && e.log === log,
        )
      ) {
        continue
      }
      const errorLines = parseErrorLines(log)
      const source = shader ? String(gl.getShaderSource(shader) ?? '') : ''
      const error: StoredError = {
        id: nextId++,
        ...base,
        stage,
        log,
        errorLines,
        context: sourceAroundErrors(source, errorLines),
        program,
        material,
      }
      stored.push(error)
      if (stored.length > MAX_ERRORS) stored.shift()
      for (const listener of listeners) listener(error)
    }
  }

  const logLikeThree = (
    gl: Loose,
    program: unknown,
    vertexShader: unknown,
    fragmentShader: unknown,
  ) => {
    const material = findMaterial(program)
    const parts = [
      'THREE.WebGLProgram: Shader Error ' + gl.getError(),
      'Material Name: ' + (material?.name ?? ''),
      'Material Type: ' + (material?.type ?? ''),
      'Program Info Log: ' + String(gl.getProgramInfoLog(program) ?? '').trim(),
      String(gl.getShaderInfoLog(vertexShader) ?? '').trim(),
      String(gl.getShaderInfoLog(fragmentShader) ?? '').trim(),
    ]
    console.error(parts.filter(Boolean).join('\n\n'))
  }

  if (r.isWebGLRenderer === true && debug) {
    previous = debug.onShaderError as ShaderErrorHandler | null | undefined
    ours = (gl, program, vertexShader, fragmentShader) => {
      try {
        record(gl, program, vertexShader, fragmentShader)
      } catch {
        // Never break the app's render for a devtool.
      }
      if (typeof previous === 'function') {
        previous(gl, program, vertexShader, fragmentShader)
      } else {
        logLikeThree(gl, program, vertexShader, fragmentShader)
      }
    }
    debug.onShaderError = ours
  }

  /** The material has since linked a different, working program. */
  const isResolved = (error: StoredError): boolean => {
    if (!error.material || !r.properties) return false
    const current = r.properties.get(error.material)?.currentProgram?.program
    if (!current || current === error.program) return false
    const gl = r.getContext?.() as Loose | undefined
    return !!gl && gl.getProgramParameter(current, gl.LINK_STATUS) === true
  }

  return {
    getErrors() {
      for (let i = stored.length - 1; i >= 0; i--) {
        if (isResolved(stored[i])) stored.splice(i, 1)
      }
      return stored.map(({program: _p, material: _m, ...error}) => error)
    },
    onError(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispose() {
      if (ours && debug && debug.onShaderError === ours) {
        debug.onShaderError = previous ?? null
      }
      ours = null
      listeners.clear()
      stored.length = 0
    },
  }
}
