/**
 * Choosing an object by clicking it in the scene. A viewport says what is under
 * the pointer (`pathTools.addObjectPicker()`), and Studio does the rest.
 */
import type {ISheetObject} from '@unseenco/backstage'
import {Atom, val} from '@unseenco/backstage/dataverse'

/** A view of the scene that objects can be picked in. */
export type ObjectPicker = {
  /**
   * The nearest object at that place on the screen that `accepts` says yes to.
   * `undefined` when there is none, or the place is outside the view.
   */
  objectAt: (
    clientX: number,
    clientY: number,
    accepts: (object: ISheetObject) => boolean,
  ) => ISheetObject | undefined
  /** Shows which object a click would choose. `undefined` shows none. */
  highlight: (object: ISheetObject | undefined) => void
}

const STUDIO_ROOT_ID = 'backstagejs-studio-root'

const pickersA = new Atom<{all: ObjectPicker[]}>({all: []})

export function addObjectPicker(picker: ObjectPicker): () => void {
  pickersA.setByPointer((p) => p.all, [...pickersA.get().all, picker])
  return () => {
    picker.highlight(undefined)
    pickersA.setByPointer(
      (p) => p.all,
      pickersA.get().all.filter((other) => other !== picker),
    )
  }
}

/** Whether there is a view to pick objects in. Reactive. */
export const canPickObjects = (): boolean =>
  val(pickersA.pointer.all).length > 0

const isInStudio = (event: Event) =>
  event
    .composedPath()
    .some((node) => node instanceof Element && node.id === STUDIO_ROOT_ID)

/** What the page would otherwise do with a click, such as select or orbit. */
const PRESSES = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'dblclick',
] as const

/**
 * Lets the user click an object in the scene. `Escape` and a click in Studio
 * outside `opener` cancel it. Other buttons and the wheel still move the view.
 * Returns a function that ends it.
 */
export function startPickingObject({
  accepts,
  opener,
  onHover,
  onEnd,
}: {
  accepts: (object: ISheetObject) => boolean
  opener: Element | null
  onHover: (object: ISheetObject | undefined) => void
  /** Called once, with what was picked. */
  onEnd: (picked: ISheetObject | undefined) => void
}): () => void {
  let hovered: ISheetObject | undefined
  const hover = (next: ISheetObject | undefined) => {
    if (next === hovered) return
    hovered = next
    for (const picker of pickersA.get().all) picker.highlight(next)
    onHover(next)
  }
  const find = ({clientX, clientY}: MouseEvent) => {
    for (const picker of pickersA.get().all) {
      const found = picker.objectAt(clientX, clientY, accepts)
      if (found) return found
    }
    return undefined
  }

  const onMove = (event: PointerEvent) => {
    if (event.buttons !== 0) return
    hover(isInStudio(event) ? undefined : find(event))
  }
  const onPress = (event: MouseEvent) => {
    if (isInStudio(event)) {
      const isDown = event.type === 'pointerdown'
      if (isDown && !(opener && event.composedPath().includes(opener))) end()
      return
    }
    if (event.button === 0) event.stopImmediatePropagation()
  }
  const onClick = (event: MouseEvent) => {
    if (isInStudio(event)) return
    event.stopImmediatePropagation()
    event.preventDefault()
    const picked = find(event)
    if (picked) end(picked)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    event.stopImmediatePropagation()
    event.preventDefault()
    end()
  }

  const cursor = document.createElement('style')
  cursor.textContent = '* { cursor: crosshair !important; }'
  document.head.append(cursor)
  window.addEventListener('pointermove', onMove, true)
  window.addEventListener('click', onClick, true)
  window.addEventListener('keydown', onKeyDown, true)
  for (const type of PRESSES) window.addEventListener(type, onPress, true)

  let hasEnded = false
  function end(picked?: ISheetObject) {
    if (hasEnded) return
    hasEnded = true
    hover(undefined)
    cursor.remove()
    window.removeEventListener('pointermove', onMove, true)
    window.removeEventListener('click', onClick, true)
    window.removeEventListener('keydown', onKeyDown, true)
    for (const type of PRESSES) window.removeEventListener(type, onPress, true)
    onEnd(picked)
  }
  return () => end()
}
