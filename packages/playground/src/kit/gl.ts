/**
 * The little WebGL 2 the canvas demos need: compile a program, set uniforms by
 * name, keep the canvas sharp. No library, so the demos stay readable.
 */
export type UniformValue =
  | number
  | boolean
  | number[]
  | {r: number; g: number; b: number}

export function getGl(
  canvas: HTMLCanvasElement,
  opts?: WebGLContextAttributes,
): WebGL2RenderingContext {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    powerPreference: 'high-performance',
    ...opts,
  })
  if (!gl) throw new Error('This demo needs WebGL 2.')
  return gl
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
) {
  const program = gl.createProgram()!
  const shaders = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].map(([type, source]) => {
    const shader = gl.createShader(type as number)!
    gl.shaderSource(shader, `#version 300 es\n${source}`)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    return shader
  })
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(
      [
        ...shaders.map((s) => gl.getShaderInfoLog(s)),
        gl.getProgramInfoLog(program),
      ]
        .filter(Boolean)
        .join('\n'),
    )
  }

  const uniforms = new Map<
    string,
    {type: number; location: WebGLUniformLocation}
  >()
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
  for (let i = 0; i < count; i++) {
    const {name, type} = gl.getActiveUniform(program, i)!
    uniforms.set(name.replace('[0]', ''), {
      type,
      location: gl.getUniformLocation(program, name)!,
    })
  }

  return {
    program,
    use: () => gl.useProgram(program),
    /** Sets uniforms on the program in use. Colours can be `{r, g, b}`. */
    set(values: Record<string, UniformValue>) {
      for (const [name, value] of Object.entries(values)) {
        const uniform = uniforms.get(name)
        if (!uniform) continue
        const {type, location} = uniform
        const list =
          typeof value === 'object' && 'r' in value
            ? [value.r, value.g, value.b]
            : typeof value === 'object'
            ? value
            : [Number(value)]
        if (type === gl.FLOAT) gl.uniform1fv(location, list)
        else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, list)
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, list)
        else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, list)
        else if (type === gl.FLOAT_MAT4)
          gl.uniformMatrix4fv(location, false, list)
        else gl.uniform1i(location, list[0])
      }
    },
  }
}

const FULLSCREEN = `
void main() {
  // One triangle that covers the screen, made from the vertex index.
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

/** A fragment shader over the whole canvas. `draw()` sets uniforms and draws. */
export function createFullscreenShader(
  canvas: HTMLCanvasElement,
  fragment: string,
) {
  const gl = getGl(canvas)
  const program = createProgram(gl, FULLSCREEN, fragment)
  gl.bindVertexArray(gl.createVertexArray())
  return {
    gl,
    draw(uniforms: Record<string, UniformValue>) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      program.use()
      program.set(uniforms)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
}

/**
 * Sizes the canvas to its box in device pixels. `quality` below 1 draws fewer
 * of them, for heavy shaders. Returns canvas pixels per CSS pixel.
 */
export function fitCanvas(canvas: HTMLCanvasElement, quality = 1): number {
  const ratio = Math.min(devicePixelRatio, 2) * quality
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  return ratio
}

/**
 * Runs `draw` every frame with the time in seconds. A frame that throws stops
 * the loop, so the error shows once instead of sixty times a second.
 */
export function loop(draw: (seconds: number, delta: number) => void) {
  let last = performance.now()
  const frame = (now: number) => {
    draw(now / 1000, Math.min((now - last) / 1000, 0.1))
    last = now
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
