import {studioTokenDefaults} from '@unseenco/backstage/studio/styles/tokens'

/** The toolbar row's height (`--studio-tb-h`). */
export const DOCKED_TOOLBAR_HEIGHT = studioTokenDefaults.toolbarHeight
/** Gutters between panes and around the tray's edge (`--studio-gap`). */
export const DOCKED_PANE_GAP = studioTokenDefaults.paneGap
export const DOCKED_TOOLBAR_BUTTON_SIZE = studioTokenDefaults.controlHeight

export const DOCKED_PANE_BACKGROUND = 'var(--studio-panel)'

export const DEFAULT_DOCKED_OUTLINE_WIDTH = studioTokenDefaults.outlineWidth
export const DEFAULT_DOCKED_DETAILS_WIDTH = studioTokenDefaults.detailsWidth
export const DEFAULT_DOCKED_SEQUENCER_HEIGHT =
  studioTokenDefaults.sequencerHeight

export const MIN_DOCKED_OUTLINE_WIDTH = 180
export const MIN_DOCKED_DETAILS_WIDTH = 280
export const MIN_DOCKED_SEQUENCER_HEIGHT = 200

export const MAX_DOCKED_OUTLINE_WIDTH = 480
export const MAX_DOCKED_DETAILS_WIDTH = 600
export const MAX_DOCKED_SEQUENCER_HEIGHT = 600
