/**
 * Follows a drag that starts on `element`. The position is a fraction of
 * `within`, so Studio's UI scale doesn't matter.
 */
export function onDrag(
  element: HTMLElement,
  within: HTMLElement,
  signal: AbortSignal,
  drag: {
    move(x: number, y: number): void
    end(): void
    cancel(): void
  },
) {
  let isDragging = false
  const move = (event: PointerEvent) => {
    const {left, top, width, height} = within.getBoundingClientRect()
    const fraction = (n: number) => Math.min(1, Math.max(0, n))
    drag.move(
      fraction((event.clientX - left) / width),
      fraction((event.clientY - top) / height),
    )
  }
  const finish = (how: 'end' | 'cancel') => () => {
    if (!isDragging) return
    isDragging = false
    drag[how]()
  }
  element.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return
      isDragging = true
      element.setPointerCapture(event.pointerId)
      move(event)
    },
    {signal},
  )
  element.addEventListener(
    'pointermove',
    (event) => {
      if (isDragging) move(event)
    },
    {signal},
  )
  element.addEventListener('pointerup', finish('end'), {signal})
  element.addEventListener('pointercancel', finish('cancel'), {signal})
}

export const addStyle = (node: HTMLElement, css: string) => {
  const style = document.createElement('style')
  style.textContent = css
  node.append(style)
}
