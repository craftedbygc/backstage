/**
 * Whether Studio is docked, given `ahistoric.dockedMode`: the layout the user
 * last chose, or `undefined` if they never chose one, which means docked.
 */
export const isDockedMode = (chosen: boolean | undefined): boolean =>
  chosen ?? true
