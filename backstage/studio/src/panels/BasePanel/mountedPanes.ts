/**
 * The content elements of the extension panes on screen, by pane id, so
 * `pane.focus()` can reach them.
 */
const contentByPaneId = new Map<string, HTMLElement>()

/** The pane to focus once it's on screen, say one in another docked tab. */
let focusWhenMounted: string | undefined

/** @returns A function that forgets it. */
export function registerPaneContent(id: string, content: HTMLElement) {
  contentByPaneId.set(id, content)
  if (focusWhenMounted === id) focusPaneContent(id)
  return () => {
    if (contentByPaneId.get(id) === content) contentByPaneId.delete(id)
  }
}

function hasFocus(content: HTMLElement): boolean {
  const {activeElement} = content.getRootNode() as Document | ShadowRoot
  if (content.contains(activeElement)) return true
  // With `styles: 'page'` the content is in the page's DOM.
  const slotted = content.querySelector('slot')?.assignedElements() ?? []
  return slotted.some((el) => el.contains(document.activeElement))
}

/** Moves keyboard focus into a pane that's about to mount, or mount again. */
export function focusPaneOnMount(id: string) {
  focusWhenMounted = id
}

/** Moves keyboard focus into an open pane, unless it's already in there. */
export function focusPaneContent(id: string) {
  const content = contentByPaneId.get(id)
  focusWhenMounted = content ? undefined : id
  if (!content || hasFocus(content)) return
  content.focus({preventScroll: true})
}
