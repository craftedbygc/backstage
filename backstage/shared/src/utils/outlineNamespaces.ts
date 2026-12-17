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
 * `defaultCollapsed` only applies when neither is set.
 */
export function resolveOutlineCollapsed(
  userCollapsed: boolean | undefined,
  config?: OutlineNamespaceConfig,
): boolean {
  return userCollapsed ?? config?.collapsed ?? config?.defaultCollapsed ?? false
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
