import {readRendererStats} from './sceneInspectorData'
import type {RendererStats} from './sceneInspectorData'
import type {ThreejsRenderer} from './types'

const STALE_UPDATE_MS = 2000

// ---------------------------------------------------------------------------
// Renderer stats across passes
// ---------------------------------------------------------------------------

type InfoLike = {
  autoReset?: boolean
  reset?: () => void
}

/**
 * `renderer.info` resets on every `render()` (WebGLRenderer) or once per
 * `setAnimationLoop` frame (WebGPURenderer, `Animation.js`; with a hand-rolled
 * rAF loop it never resets). Either way, while a pane is open we take over:
 * `autoReset` off, then `update()` snapshots the previous frame (all its
 * passes) and resets. An app that already turned `autoReset` off keeps
 * control: we only read.
 */
export function createStatsCapture(renderer: ThreejsRenderer) {
  let users = 0
  let engaged = false
  let owned = false
  let lastUpdate = 0
  let latest: RendererStats | null = null

  const getInfo = (): InfoLike | undefined =>
    (renderer as unknown as {info?: InfoLike}).info

  const disengage = () => {
    const info = getInfo()
    // Only ever flipped from true, so true is what we restore.
    if (owned && info) info.autoReset = true
    engaged = false
    owned = false
    latest = null
  }

  return {
    retain() {
      users++
    },
    release() {
      users = Math.max(0, users - 1)
      if (users === 0) disengage()
    },
    update() {
      if (users === 0) return
      const info = getInfo()
      if (!info) return
      if (!engaged) {
        engaged = true
        if (info.autoReset === true && typeof info.reset === 'function') {
          owned = true
          info.autoReset = false
        }
      }
      lastUpdate = performance.now()
      if (owned) {
        latest = readRendererStats(renderer)
        info.reset?.()
      }
    },
    /** Give `autoReset` back when the app stopped calling `update()`. */
    checkStale() {
      if (engaged && performance.now() - lastUpdate > STALE_UPDATE_MS) {
        disengage()
      }
    },
    read(): RendererStats | null {
      return latest ?? readRendererStats(renderer)
    },
    dispose() {
      users = 0
      disengage()
    },
  }
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

const compact = (n: number): string => {
  if (n >= 1e6) return `${+(n / 1e6).toFixed(2)}M`
  if (n >= 1e4) return `${+(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

export const int = (n: number): string => n.toLocaleString('en-US')

const bytes = (n: number): string => {
  if (n >= 2 ** 30) return `${(n / 2 ** 30).toFixed(2)} GB`
  if (n >= 2 ** 20) return `${(n / 2 ** 20).toFixed(1)} MB`
  if (n >= 2 ** 10) return `${(n / 2 ** 10).toFixed(1)} KB`
  return `${n} B`
}

export const vec = (v: readonly number[]): string =>
  v.map((n) => +n.toFixed(3)).join(', ')

export function statsText(stats: RendererStats): string {
  const parts = [
    stats.backend,
    `${int(stats.drawCalls)} calls`,
    `${compact(stats.triangles)} tris`,
  ]
  if (stats.lines > 0) parts.push(`${compact(stats.lines)} lines`)
  if (stats.points > 0) parts.push(`${compact(stats.points)} points`)
  parts.push(`${int(stats.geometries)} geo`, `${int(stats.textures)} tex`)
  if (stats.programs !== null) parts.push(`${int(stats.programs)} prog`)
  if (stats.memoryBytes !== null) parts.push(bytes(stats.memoryBytes))
  return parts.join(' · ')
}
