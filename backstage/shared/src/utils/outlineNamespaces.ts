import {validateAndSanitiseSlashedPathOrThrow} from '@unseenco/backstage-shared/utils/slashedPaths'
import type {SheetId} from '@unseenco/backstage-shared/utils/ids'

export type OutlineNamespaceConfig = {
  defaultCollapsed?: boolean
  collapsed?: boolean
}

export function formatOutlineNamespacePathKey(pathSegments: string[]): string {
  return pathSegments.join(' / ')
}

export function parseOutlineNamespacePath(
  namespacePath: string,
  fnName: string,
): string[] {
  return validateAndSanitiseSlashedPathOrThrow(namespacePath, fnName).split(
    /\s*\/\s*/g,
  )
}

export function getOutlineNamespaceItemKey(
  sheetId: SheetId,
  pathSegments: string[],
): string {
  return `namespace:${sheetId}:${pathSegments.join('/')}`
}

/**
 * Resolves whether an outline item is collapsed. A user-set state always wins
 * (including an explicit `false`), then an explicit programmatic `collapsed`;
 * `defaultCollapsed` only applies when neither is set, and the Studio-wide
 * `globalDefaultCollapsed` (`studio.initialize({collapseOutlineFolders})`) is the
 * last fallback.
 */
export function resolveOutlineCollapsed(
  userCollapsed: boolean | undefined,
  config?: OutlineNamespaceConfig,
  globalDefaultCollapsed = false,
): boolean {
  return (
    userCollapsed ??
    config?.collapsed ??
    config?.defaultCollapsed ??
    globalDefaultCollapsed
  )
}

/**
 * Records the user's collapse choice. `false` is stored explicitly (not
 * deleted) so that it keeps overriding `defaultCollapsed`.
 */
export function setUserOutlineCollapsed(
  collapsedItems: Record<string, boolean | undefined>,
  itemKey: string,
  isCollapsed: boolean,
): void {
  collapsedItems[itemKey] = isCollapsed
}

let labelCollator: Intl.Collator | undefined

/** Made when something is sorted: it takes milliseconds, and only Studio sorts. */
const getLabelCollator = () =>
  (labelCollator ??= new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: 'base',
  }))

/** An outline entry (object and/or folder) to be ordered among its siblings. */
type OutlineSortable = {
  label: string
  /**
   * Priority order: lower numbers first, ahead of items without one. For a
   * folder this is the lowest `order` among its descendants.
   */
  order?: number
}

/**
 * Orders outline siblings: prioritised items first (lower `order` first), then
 * alphabetically (case-insensitive, natural numbers, Box 2 before Box 10).
 * Ties on `order` fall back to the alphabetical rule.
 */
export function compareOutlineEntries(
  a: OutlineSortable,
  b: OutlineSortable,
): number {
  const aOrder = isValidOrder(a.order) ? a.order : undefined
  const bOrder = isValidOrder(b.order) ? b.order : undefined
  if (aOrder !== bOrder) {
    if (aOrder === undefined) return 1
    if (bOrder === undefined) return -1
    if (aOrder !== bOrder) return aOrder - bOrder
  }
  return (
    getLabelCollator().compare(a.label, b.label) ||
    (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)
  )
}

/** Lowest defined order of the given values, ignoring `undefined`. */
export function minOutlineOrder(
  ...orders: Array<number | undefined>
): number | undefined {
  let min: number | undefined
  for (const o of orders) {
    if (isValidOrder(o) && (min === undefined || o < min)) min = o
  }
  return min
}

function isValidOrder(o: number | undefined): o is number {
  return typeof o === 'number' && !Number.isNaN(o)
}
