/** Clicking object rows in the outline: one, several, or a range of them. */
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {isSheetObject} from '@unseenco/backstage-shared/instanceTypes'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import {toggleVersionsPanel} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {
  closeOpenClip,
  getOpenClip,
} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {
  getStudioActiveSequenceVariant,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

/** An object has a row under each variant that overrides it. */
export type ObjectRow = {object: SheetObject; variant: SequenceVariantId}

type ClickIntent = 'replace' | 'toggle' | 'range'

export const getClickIntent = (e: {
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}): ClickIntent =>
  e.shiftKey ? 'range' : e.ctrlKey || e.metaKey ? 'toggle' : 'replace'

/** GSAP rows and a sheet's own props are only ever selected alone. */
export const canMultiSelect = (object: SheetObject): boolean =>
  !isGsapSheetObjectKey(object.address.objectKey) &&
  !isSheetPropsObjectKey(object.address.objectKey)

const isSameRow = (a: ObjectRow, b: ObjectRow) =>
  a.object === b.object && a.variant === b.variant

const isActiveRow = ({object, variant}: ObjectRow) =>
  getStudioActiveSequenceVariant(object.sheet.address) === variant

//region the rows on screen
const rowElements = new Map<HTMLElement, ObjectRow>()
/** Where a range starts: the last row clicked without `Shift`. */
let anchor: ObjectRow | undefined

/** Lets ranges find the row. Returns a function that forgets it. */
export function registerObjectRow(el: HTMLElement, row: ObjectRow): () => void {
  rowElements.set(el, row)
  return () => {
    rowElements.delete(el)
  }
}

/** The object rows from top to bottom, without those in collapsed parents. */
function getVisibleRows(): ObjectRow[] {
  return [...rowElements]
    .filter(([el]) => !el.closest('[data-collapsed]'))
    .sort(([a], [b]) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
    .map(([, row]) => row)
}
//endregion

/** The selected objects that more can be added to. Reactive. */
const readSelectedObjects = (): SheetObject[] =>
  getOutlineSelection().filter(
    (item): item is SheetObject => isSheetObject(item) && canMultiSelect(item),
  )

/**
 * Whether the rows can be selected along with the objects: in one project, and
 * under the variant that is shown of a sheet that has some of them.
 */
const canJoin = (objects: SheetObject[], {object, variant}: ObjectRow) =>
  objects.every(
    ({sheet}) =>
      sheet.project === object.sheet.project &&
      (sheet !== object.sheet || isActiveRow({object, variant})),
  )

function setSelection(objects: SheetObject[], shown: ObjectRow) {
  // Selected here, the source of an unfolded clip shows its own timeline. A path
  // has none
  if (!isBackstageLiteStudio()) {
    const open = getOpenClip()
    if (open && !open.pathProp && objects.includes(open.sourceObject)) {
      closeOpenClip()
    }
  }
  getStudio().transaction(({stateEditors}) => {
    setStudioActiveSequenceVariant(
      shown.object.sheet.address,
      shown.variant,
      stateEditors,
    )
    stateEditors.studio.historic.panels.outline.selection.set(objects)
  })
}

export function selectOnlyRow(row: ObjectRow): void {
  anchor = row
  setSelection([row.object], row)
}

/** The rows between the anchor and `row`, starting at the anchor. */
function getRange(row: ObjectRow): SheetObject[] | undefined {
  const rows = getVisibleRows()
  const indexOf = (wanted: ObjectRow) =>
    rows.findIndex((other) => isSameRow(other, wanted))

  const selected = readSelectedObjects()
  const start = [
    anchor,
    // It was made or selected some other way.
    ...selected.reverse().map((object) => ({
      object,
      variant: getStudioActiveSequenceVariant(object.sheet.address),
    })),
  ].find((candidate) => candidate && indexOf(candidate) !== -1)
  if (!start || !canMultiSelect(start.object)) return undefined

  const {sheet} = row.object
  if (start.object.sheet.project !== sheet.project) return undefined
  if (start.object.sheet === sheet && start.variant !== row.variant) {
    return undefined
  }

  const from = indexOf(start)
  const to = indexOf(row)
  const between = rows.slice(Math.min(from, to), Math.max(from, to) + 1)
  if (from > to) between.reverse()
  anchor = start
  return between
    .filter(
      (other) =>
        canMultiSelect(other.object) &&
        other.object.sheet.project === sheet.project &&
        (other.object.sheet === sheet
          ? other.variant === row.variant
          : isActiveRow(other)),
    )
    .map(({object}) => object)
}

/** What a click on an object's row does. The object clicked last comes last. */
export function clickObjectRow(row: ObjectRow, intent: ClickIntent): void {
  // Versions has the Details pane's slot: show what was clicked
  toggleVersionsPanel(false)
  if (intent !== 'replace' && canMultiSelect(row.object)) {
    if (intent === 'toggle') {
      toggleObjectRows([row])
      anchor = row
      return
    }
    const range = getRange(row)
    if (range) {
      setSelection(range, row)
      return
    }
  }
  selectOnlyRow(row)
}

/**
 * Adds rows of one sheet and variant to the selection, or takes them out if
 * they're all in it. `Ctrl` + click, on a row or a folder of them.
 */
export function toggleObjectRows(rows: ObjectRow[]): void {
  const added = rows.filter(({object}) => canMultiSelect(object))
  if (added.length === 0) return
  const [shown] = added
  const objects = added.map(({object}) => object)

  const selected = readSelectedObjects()
  if (!canJoin(selected, shown)) {
    setSelection(objects, shown)
    return
  }
  const others = selected.filter((object) => !objects.includes(object))
  const areAllSelected = others.length === selected.length - objects.length
  setSelection(areAllSelected ? others : [...others, ...objects], shown)
}

/** The selected objects, if there are several. Reactive. */
export function getMultiSelection(): SheetObject[] {
  const selected = readSelectedObjects()
  return selected.length > 1 ? selected : []
}

/** Whether the row's menu is the one of the whole selection. Reactive. */
export const isInMultiSelection = (row: ObjectRow): boolean =>
  getMultiSelection().includes(row.object) && isActiveRow(row)

/** A right-click on a row outside the selection selects only that row. */
export function selectRowForMenu(row: ObjectRow): void {
  if (!getOutlineSelection().includes(row.object) || !isActiveRow(row)) {
    selectOnlyRow(row)
  }
}
