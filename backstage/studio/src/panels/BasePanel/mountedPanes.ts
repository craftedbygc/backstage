/**
 * The content elements of the extension panes on screen, by pane id, so
 * `pane.focus()` can reach them.
 */
const contentByPaneId = new Map<string, HTMLElement>()

/** @returns A function that forgets it. */
export function registerPaneContent(id: string, content: HTMLElement) {
  contentByPaneId.set(id, content)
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

/** Moves keyboard focus into a pane, unless it's already in there. */
export function focusPaneContent(id: string) {
  const content = contentByPaneId.get(id)
  if (!content || hasFocus(content)) return
  content.focus({preventScroll: true})
}
