// Keeps fog out of the orbit camera's view. Fog is zeroed through its uniforms
// (never by removing `scene.fog`), so no shader program changes between a fogged
// and an unfogged render, and it is put back as soon as the render is over.
import type {Camera, Scene} from 'three'

/** Past any depth, so linear fog never reaches anything. */
const NEVER_NEAR = 1e30
const NEVER_FAR = 2e30

type Fog = {near?: number; far?: number; density?: number}

type Saved = {fog: Fog; values: Fog; hidden: Fog}

function hide(fog: Fog): Saved | null {
  const hidden: Fog =
    typeof fog.density === 'number'
      ? {density: 0}
      : typeof fog.near === 'number'
        ? {near: NEVER_NEAR, far: NEVER_FAR}
        : {}
  const keys = Object.keys(hidden) as (keyof Fog)[]
  // Already hidden by an outer render of the same scene.
  if (keys.every((key) => fog[key] === hidden[key])) return null
  const values: Fog = {}
  for (const key of keys) values[key] = fog[key]
  Object.assign(fog, hidden)
  return {fog, values, hidden}
}

function restore({fog, values, hidden}: Saved): void {
  for (const key of Object.keys(values) as (keyof Fog)[]) {
    // Leave anything written during the render.
    if (fog[key] === hidden[key]) fog[key] = values[key]
  }
}

export type OrbitFog = {
  /** Puts back fog left hidden by a render that threw. Call between frames. */
  restore(): void
  dispose(): void
}

export function createOrbitFog({
  scenes,
  isHidden,
}: {
  scenes: Scene[]
  /** Whether a render with `camera` is the orbit view, with fog off. */
  isHidden: (camera: Camera) => boolean
}): OrbitFog {
  const stack: (Saved | null)[] = []
  let disposed = false

  const restoreAll = () => {
    while (stack.length) {
      const saved = stack.pop()
      if (saved) restore(saved)
    }
  }

  const unhooks = [...new Set(scenes)].map((scene) => {
    const wrap = (
      name: 'onBeforeRender' | 'onAfterRender',
      run: (camera: Camera) => void,
    ) => {
      const target = scene as unknown as Record<string, unknown>
      const own = Object.prototype.hasOwnProperty.call(target, name)
        ? (target[name] as (...args: unknown[]) => void)
        : undefined
      const wrapper = function (this: Scene, ...args: unknown[]) {
        // Looked up on each call: the prototype may be patched later.
        const previous =
          own ?? (Object.getPrototypeOf(this) as Record<string, unknown>)[name]
        ;(previous as ((...a: unknown[]) => void) | undefined)?.apply(
          this,
          args,
        )
        if (!disposed) run(args[2] as Camera)
      }
      target[name] = wrapper
      return () => {
        // If someone wrapped ours since, it stays and only passes through.
        if (target[name] !== wrapper) return
        if (own) target[name] = own
        else delete target[name]
      }
    }

    const unwrapBefore = wrap('onBeforeRender', (camera) => {
      const fog = scene.fog as Fog | null
      stack.push(fog && isHidden(camera) ? hide(fog) : null)
    })
    const unwrapAfter = wrap('onAfterRender', () => {
      const saved = stack.pop()
      if (saved) restore(saved)
    })
    return () => {
      unwrapBefore()
      unwrapAfter()
    }
  })

  return {
    restore: restoreAll,
    dispose() {
      restoreAll()
      disposed = true
      for (const unhook of unhooks) unhook()
    },
  }
}
