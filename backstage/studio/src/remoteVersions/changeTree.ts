/**
 * The grouping tree the merge and unsaved changes dialogs show beside their
 * changes: sheets, the object namespaces (folders) the outline shows, objects
 * and, for the merge, props. Pure.
 */
import {isWholeSheetKey} from '@unseenco/backstage-shared/utils/wholeSheet'
import {splitObjectKeyNamespacePath} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/sequenceEditorObjectNamespaces'

type ChangeTreeLevel = 'project' | 'sheet' | 'folder' | 'object' | 'prop'

/** One group a change is in. Its key is also the tree's filter key. */
export type ChangeTreeStep = {
  key: string
  label: string
  level: ChangeTreeLevel
}

export type ChangeTreeNode = ChangeTreeStep & {
  /** How many changes it holds. */
  count: number
  /** Something under it is flagged (the merge: an unresolved conflict). */
  flagged: boolean
  children: ChangeTreeNode[]
}

/** The object row for sheet-level values (sequence length…). */
export const SHEET_SETTINGS_LABEL = 'Sheet settings'

/** The object row for clips of other sheets, as in the sequencer. */
export const SHEET_CLIPS_LABEL = 'Sheets'

/**
 * The folder and object steps of an object key, as the outline nests it
 * (`Hero / Title` is `Title` in folder `Hero`). Keys start with `prefix`
 * (the sheet's address); sheet-level values (no object) are "Sheet settings".
 */
export function objectSteps(
  prefix: unknown[],
  objectKey: string | undefined,
): ChangeTreeStep[] {
  if (objectKey === undefined)
    return [
      {
        key: JSON.stringify([...prefix, 0]),
        label: SHEET_SETTINGS_LABEL,
        level: 'object',
      },
    ]
  const parts = isWholeSheetKey(objectKey)
    ? [SHEET_CLIPS_LABEL]
    : splitObjectKeyNamespacePath(objectKey)
  const steps: ChangeTreeStep[] = parts.slice(0, -1).map((label, i) => ({
    key: JSON.stringify([...prefix, 1, ...parts.slice(0, i + 1)]),
    label,
    level: 'folder',
  }))
  steps.push({
    key: JSON.stringify([...prefix, objectKey]),
    label: parts[parts.length - 1] ?? objectKey,
    level: 'object',
  })
  return steps
}

/**
 * Items grouped by their steps (shallow to deep), in the items' order, with
 * how many items each group holds.
 */
export function buildChangeTreeFrom<T>(
  items: T[],
  stepsOf: (item: T) => ChangeTreeStep[],
  isFlagged: (item: T) => boolean = () => false,
): ChangeTreeNode[] {
  const nodes = new Map<string, ChangeTreeNode>()
  const roots: ChangeTreeNode[] = []
  for (const item of items) {
    const flagged = isFlagged(item)
    let parent: ChangeTreeNode | undefined
    for (const step of stepsOf(item)) {
      let node = nodes.get(step.key)
      if (!node) {
        node = {...step, count: 0, flagged: false, children: []}
        nodes.set(step.key, node)
        ;(parent ? parent.children : roots).push(node)
      }
      node.count++
      if (flagged) node.flagged = true
      parent = node
    }
  }
  return roots
}

/** The tree's rows, depth first, skipping what's under closed nodes. */
export function flattenTree(
  nodes: ChangeTreeNode[],
  isOpen: (node: ChangeTreeNode) => boolean = () => true,
  depth = 0,
  out: Array<{node: ChangeTreeNode; depth: number}> = [],
) {
  for (const node of nodes) {
    out.push({node, depth})
    if (node.children.length && isOpen(node))
      flattenTree(node.children, isOpen, depth + 1, out)
  }
  return out
}

/**
 * What starts collapsed. A short tree starts open. A long one starts with
 * its sheets closed when there are several, otherwise with its folders
 * closed.
 */
export function initiallyCollapsed(
  tree: ChangeTreeNode[],
  maxRows = 40,
): Set<string> {
  const all = flattenTree(tree)
  if (all.length <= maxRows) return new Set()
  const sheets = all.filter((r) => r.node.level === 'sheet')
  const closing =
    sheets.length > 1 ? sheets : all.filter((r) => r.node.level === 'folder')
  return new Set(closing.map((r) => r.node.key))
}
