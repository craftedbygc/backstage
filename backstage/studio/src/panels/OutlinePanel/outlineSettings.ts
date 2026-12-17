let collapseFoldersByDefault = false

/** Set from `studio.initialize({collapseOutlineFolders})`. */
export function setCollapseOutlineFoldersByDefault(value: boolean): void {
  collapseFoldersByDefault = value
}

export function getCollapseOutlineFoldersByDefault(): boolean {
  return collapseFoldersByDefault
}
