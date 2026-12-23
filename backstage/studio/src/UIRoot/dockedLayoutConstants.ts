import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'

/** The toolbar row's height (`--studio-tb-h`). */
export const DOCKED_TOOLBAR_HEIGHT = studioTokenDefaults.toolbarHeight
/** Gutters between panes and around the tray's edge (`--studio-gap`). */
export const DOCKED_PANE_GAP = studioTokenDefaults.paneGap

export const DEFAULT_DOCKED_OUTLINE_WIDTH = studioTokenDefaults.outlineWidth
export const DEFAULT_DOCKED_DETAILS_WIDTH = studioTokenDefaults.detailsWidth
export const DEFAULT_DOCKED_PANES_WIDTH = 340
export const DEFAULT_DOCKED_SEQUENCER_HEIGHT =
  studioTokenDefaults.sequencerHeight

export const MIN_DOCKED_OUTLINE_WIDTH = 180
export const MIN_DOCKED_DETAILS_WIDTH = 280
export const MIN_DOCKED_PANES_WIDTH = 220
export const MIN_DOCKED_SEQUENCER_HEIGHT = 200

export const MAX_DOCKED_OUTLINE_WIDTH = 480
export const MAX_DOCKED_DETAILS_WIDTH = 600
export const MAX_DOCKED_PANES_WIDTH = 600
export const MAX_DOCKED_SEQUENCER_HEIGHT = 600

/** The extension panes' column gets narrower before the page gets narrower than this. */
export const MIN_DOCKED_PAGE_WIDTH = 320

/**
 * The widest the extension panes' column can be.
 *
 * @param available - The width it shares with the page.
 */
export const maxDockedPanesWidth = (available: number) =>
  Math.min(
    Math.max(available - MIN_DOCKED_PAGE_WIDTH, MIN_DOCKED_PANES_WIDTH),
    MAX_DOCKED_PANES_WIDTH,
  )
