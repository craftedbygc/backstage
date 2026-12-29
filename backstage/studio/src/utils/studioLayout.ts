/** The `layout` and `paneAnchor` options of `studio.initialize()`. */
export type StudioLayout = 'panes' | 'single-pane' | 'details-only'

/** A corner, or the distance in pixels from one or two sides of the window. */
export type PaneAnchor =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | {left?: number; right?: number; top?: number; bottom?: number}

let layout: StudioLayout = 'panes'
let anchor: PaneAnchor = 'top-right'

export function setStudioLayout(
  newLayout: StudioLayout = 'panes',
  newAnchor: PaneAnchor = 'top-right',
) {
  layout = newLayout
  anchor = newAnchor
}

/** One pane lists the objects with their props, instead of Outline and Details. */
export const isSinglePane = (): boolean => layout !== 'panes'

/** Only that pane shows, for a site's visitors. */
export const isDetailsOnly = (): boolean => layout === 'details-only'

export const getPaneAnchor = (): PaneAnchor => anchor
