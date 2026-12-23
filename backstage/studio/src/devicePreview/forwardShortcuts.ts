/**
 * Lets Studio's shortcuts work after a click in the preview, which moves
 * keyboard focus into it. A focused control of the page keeps its keys, as it
 * does outside the preview.
 */
export function forwardShortcuts(from: Window): void {
  from.addEventListener('keydown', (event) => {
    const {body, documentElement} = from.document
    if (event.defaultPrevented) return
    if (event.target !== body && event.target !== documentElement) return

    const copy = new KeyboardEvent('keydown', {
      key: event.key,
      code: event.code,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      repeat: event.repeat,
      isComposing: event.isComposing,
      bubbles: true,
      cancelable: true,
    })
    document.body.dispatchEvent(copy)
    if (copy.defaultPrevented) event.preventDefault()
  })
}
