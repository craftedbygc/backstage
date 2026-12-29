import {isSinglePane} from '@unseenco/backstage/studio/utils/studioLayout'

/**
 * Whether Studio is docked, given `ahistoric.dockedMode`: the layout the user
 * last chose, or `undefined` if they never chose one, which means docked. The
 * single pane layout always floats.
 */
export const isDockedMode = (chosen: boolean | undefined): boolean =>
  !isSinglePane() && (chosen ?? true)
