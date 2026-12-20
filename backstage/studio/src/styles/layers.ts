/**
 * Studio's stacking order in floating mode, bottom to top. Everything here
 * shares one stacking context (`#pointer-root`, UIRoot's fixed root), so
 * these numbers compare directly. Set inline from TS (not in CSS modules),
 * so panes and the toolbar always come from the same build.
 *
 * Nothing in a pane may create a layer above `toolbar`: pressed panes are
 * capped at `floatingPaneMax` however many presses there have been.
 */
export const studioLayers = {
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
  /** The floating toolbar's capsules: above every pane. */
  toolbar: 90,
  /**
   * Menus, popovers, tooltips and the keyframe pill (the portal layer,
   * `PortalLayer` in css.tsx). Also above docked panes' `.wrapper` (1000).
   */
  portal: 1001,
} as const
