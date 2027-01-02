/**
 * Studio's stacking order in floating mode, bottom to top. Everything here
 * shares one stacking context (`#pointer-root`, UIRoot's fixed root), so
 * these numbers compare directly. Set inline from TS (not in CSS modules),
 * so panes and the toolbar always come from the same build.
 *
 * Floating panes draw above the toolbar, so a pane dragged over it keeps its
 * bar grabbable. Pressed panes are capped at `floatingPaneMax` however many
 * presses there have been, so they never reach `portal` (menus stay on top).
 */
export const studioLayers = {
  /** The floating toolbar's capsules: below every pane. */
  toolbar: 9,
  /** Extension panes, until pressed. */
  floatingPluginPane: 10,
  /** The sequencer, until pressed. */
  floatingSequencer: 11,
  /** Outline and Details/Versions, until pressed. */
  floatingSidePane: 12,
  /** Pressed panes stack from here (last pressed highest)… */
  floatingPaneRaised: 20,
  /** …up to here. */
  floatingPaneMax: 89,
  /** Where a dragged pane would merge: above the pane itself. */
  paneDropHint: 90,
  /**
   * The notifications panel: above every pane. It ties with docked panes'
   * `.wrapper` (1000) and wins by coming later in the DOM.
   */
  notifications: 1000,
  /** The onboarding tour: later in the DOM than what it points at, too. */
  tour: 1000,
  /**
   * Menus, popovers, tooltips and the keyframe pill (the portal layer,
   * `PortalLayer` in css.tsx). Also above docked panes' `.wrapper` (1000).
   */
  portal: 1001,
} as const
