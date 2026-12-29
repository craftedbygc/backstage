import type {TransformMode} from './transformControlsSetup'

export type ViewportShortcutsConfig = {
  /** False while `studio.disableKeyboardShortcuts()` is in effect. */
  isEnabled?: () => boolean
  /** The element that receives orbit input: shortcuts only fire while the pointer is over it. */
  target: HTMLElement
  isOrbitMode: () => boolean
  /** True while the gizmo is being dragged. */
  isGizmoActive: () => boolean
  /** Frame the selection. Returns false when there is nothing to frame. */
  onFrame: () => boolean
  onTransformMode: (mode: TransformMode) => void
  /** Leave isolation, else clear the selection. Returns false when there was nothing to do. */
  onEscape: () => boolean
}

export type ViewportShortcuts = {
  dispose: () => void
}

const TRANSFORM_KEYS: Record<string, TransformMode> = {
  w: 'translate',
  e: 'rotate',
  r: 'scale',
}

const TEXT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])
const EDITABLE_VALUES = new Set(['', 'true', 'plaintext-only'])

function isTypingTarget(element: EventTarget): boolean {
  const el = element as Partial<HTMLElement>
  if (typeof el.tagName !== 'string') return false
  if (TEXT_TAGS.has(el.tagName.toUpperCase())) return true
  if (el.isContentEditable === true) return true
  const attribute = el.getAttribute?.('contenteditable')
  return attribute !== null && attribute !== undefined
    ? EDITABLE_VALUES.has(attribute.toLowerCase())
    : false
}

/**
 * True when the key press came from somewhere the user types. Studio renders
 * into a shadow root, so the event is retargeted to its host: look at the
 * whole composed path, not just `event.target`.
 */
export function isTypingEvent(event: Event): boolean {
  return event.composedPath().some(isTypingTarget)
}

/**
 * Viewport keys, only in orbit mode with the pointer over the canvas:
 * F frames, W/E/R pick the gizmo mode, Escape leaves isolation and then
 * clears the selection. Handled keys are consumed so Studio's own shortcuts
 * (which skip `defaultPrevented` events) and the page don't also react.
 */
export function setupViewportShortcuts(
  config: ViewportShortcutsConfig,
): ViewportShortcuts {
  const {target} = config
  let pointerOver = false

  const onEnter = () => {
    pointerOver = true
  }
  const onLeave = () => {
    pointerOver = false
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!pointerOver || !config.isOrbitMode()) return
    if (config.isEnabled?.() === false) return
    if (event.defaultPrevented || event.repeat || event.isComposing) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (config.isGizmoActive()) return
    if (isTypingEvent(event)) return

    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    let handled = false
    if (key === 'f') handled = config.onFrame()
    else if (key === 'Escape') handled = config.onEscape()
    else if (TRANSFORM_KEYS[key]) {
      config.onTransformMode(TRANSFORM_KEYS[key])
      handled = true
    }
    if (!handled) return

    event.preventDefault()
    event.stopPropagation()
  }

  target.addEventListener('pointerenter', onEnter)
  target.addEventListener('pointerleave', onLeave)
  window.addEventListener('keydown', onKeyDown, true)

  return {
    dispose() {
      target.removeEventListener('pointerenter', onEnter)
      target.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('keydown', onKeyDown, true)
      pointerOver = false
    },
  }
}
