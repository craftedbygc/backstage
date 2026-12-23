import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {usePrism} from '@unseenco/backstage/react'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import {ObjectItem} from './ObjectItem'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import BaseItem from '@unseenco/backstage/studio/panels/OutlinePanel/BaseItem'
import {FolderIcon} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineIcons'
import {
  ensureNamespacePath,
  isSheetObjectVisibleInOutline,
  parseOutlineNamespacePath,
  useCollapseStateInOutlinePanel,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import type {NamespacedObjects} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  getOutlineSearchQuery,
  useOutlineSearchQuery,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearch'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {
  compareOutlineEntries,
  minOutlineOrder,
} from '@unseenco/backstage-shared/utils/outlineNamespaces'
import {isObjectOverriddenInVariant} from '@unseenco/backstage/studio/utils/variantObjectOverrides'

const ObjectsList: React.FC<{
  depth: number
  sheet: Sheet
  variant: SequenceVariantId
}> = ({sheet, depth, variant}) => {
  return usePrism(() => {
    const objectsMap = val(sheet.objectsP)
    // Reads the whole sheet's state, which changes on every edit.
    const keysInVariant = stableVal(
      'keysInVariant',
      () =>
        Object.keys(objectsMap).filter((objectKey) =>
          isObjectOverriddenInVariant(
            sheet.address,
            variant,
            objectKey as ObjectAddressKey,
          ),
        ),
      [objectsMap, sheet, variant],
    )
    const query = getOutlineSearchQuery()
    // A sheet whose own name matches shows all of its objects.
    const filterObjects =
      query !== '' && !matchesOutlineQuery(query, sheet.address.sheetId)
    const objects = Object.values(objectsMap)
      .filter((a): a is SheetObject => a != null)
      .filter((object) => isSheetObjectVisibleInOutline(object))
      .filter(
        (object) =>
          !filterObjects ||
          matchesOutlineQuery(query, object.address.objectKey) ||
          matchesOutlineQuery(query, object.template.getTypeLabel() ?? ''),
      )
      .filter((object) => keysInVariant.includes(object.address.objectKey))

    const rootObject: NamespacedObjects = new Map()
    objects.forEach((object) => {
      addToNamespace(rootObject, object)
    })

    const outlineNamespaces = val(
      getStudio().atomP.ahistoric.coreByProject[sheet.address.projectId]
        .sheetsById[sheet.address.sheetId].outlineNamespaces,
    )

    if (outlineNamespaces && !filterObjects) {
      Object.keys(outlineNamespaces).forEach((namespacePathKey) => {
        ensureNamespacePath(
          rootObject,
          parseOutlineNamespacePath(
            namespacePathKey,
            'sheet.declareOutlineNamespace',
          ),
        )
      })
    }

    return (
      <NamespaceTree
        namespace={rootObject}
        visualIndentation={depth}
        path={[]}
        sheet={sheet}
        variant={variant}
      />
    )
  }, [sheet, depth, variant])
}

function NamespaceTree(props: {
  namespace: NamespacedObjects
  visualIndentation: number
  path: string[]
  sheet: Sheet
  variant: SequenceVariantId
}) {
  return (
    <>
      {sortNamespaceEntries(props.namespace).map(
        ([label, {object, nested}]) => {
          return (
            <Namespace
              key={label}
              label={label}
              object={object}
              nested={nested}
              visualIndentation={props.visualIndentation}
              path={props.path}
              sheet={props.sheet}
              variant={props.variant}
            />
          )
        },
      )}
    </>
  )
}

function Namespace(props: {
  nested?: NamespacedObjects
  label: string
  object?: SheetObject
  visualIndentation: number
  path: string[]
  sheet: Sheet
  variant: SequenceVariantId
}) {
  const {nested, label, object, sheet} = props
  const {collapsed, setCollapsed} = useCollapseStateInOutlinePanel({
    type: 'namespace',
    sheet,
    path: [...props.path, label],
  })

  const searching = useOutlineSearchQuery() !== ''

  const nestedChildrenElt = nested && (
    <NamespaceTree
      namespace={nested}
      path={[...props.path, label]}
      // Question: will there be key conflict if two components have the same labels?
      key={'namespaceTree(' + label + ')'}
      visualIndentation={props.visualIndentation + 1}
      sheet={sheet}
      variant={props.variant}
    />
  )
  const sameNameElt = object && (
    <ObjectItem
      depth={props.visualIndentation}
      key={'objectPath(' + object.address.objectKey + ')'}
      sheetObject={object}
      overrideLabel={label}
      variant={props.variant}
    />
  )

  return (
    <React.Fragment key={`${label} - ${props.visualIndentation}`}>
      {sameNameElt}
      {nestedChildrenElt && (
        <BaseItem
          selectionStatus="not-selectable"
          label={label}
          icon={<FolderIcon />}
          // key necessary for no duplicate keys (next to other React.Fragments)
          key={`baseItem(${label})`}
          depth={props.visualIndentation}
          children={nestedChildrenElt}
          collapsed={collapsed && !searching}
          setIsCollapsed={setCollapsed}
        />
      )}
    </React.Fragment>
  )
}

export default ObjectsList

function getNamespaceOrder(entry: {
  object?: SheetObject
  nested?: NamespacedObjects
}): number | undefined {
  let order = entry.object?.template.getOutlineOrder()
  if (entry.nested) {
    for (const child of entry.nested.values()) {
      order = minOutlineOrder(order, getNamespaceOrder(child))
    }
  }
  return order
}

/** Alphabetical (natural, case-insensitive), with `outlineOrder` priority first. */
function sortNamespaceEntries(namespace: NamespacedObjects) {
  return [...namespace.entries()]
    .map(([label, entry]) => ({
      label,
      entry,
      order: getNamespaceOrder(entry),
    }))
    .sort(compareOutlineEntries)
    .map(({label, entry}) => [label, entry] as const)
}

function addToNamespace(
  mutObjects: NamespacedObjects,
  object: SheetObject,
  path = getObjectNamespacePath(object),
) {
  const [next, ...rest] = path
  let existing = mutObjects.get(next)
  if (!existing) {
    existing = {
      nested: undefined,
      object: undefined,
      path: [...path],
    }
    mutObjects.set(next, existing)
  }

  if (rest.length === 0) {
    console.assert(
      !existing.object,
      'expect not to have existing object with same name',
      {existing, object},
    )
    existing.object = object
  } else {
    if (!existing.nested) {
      existing.nested = new Map()
    }

    addToNamespace(existing.nested, object, rest)
  }
}

function getObjectNamespacePath(object: SheetObject): string[] {
  let existing = OBJECT_SPLITS_MEMO.get(object)
  if (!existing) {
    existing = object.address.objectKey.split(
      RE_SPLIT_BY_SLASH_WITHOUT_WHITESPACE,
    )
    console.assert(existing.length > 0, 'expected not empty')
    OBJECT_SPLITS_MEMO.set(object, existing)
  }
  return existing
}
/**
 * Relying on the fact we try to "sanitize paths" earlier.
 * Go look for `sanifySlashedPath` in a `utils/slashedPaths.ts`.
 */
const RE_SPLIT_BY_SLASH_WITHOUT_WHITESPACE = /\s*\/\s*/g
const OBJECT_SPLITS_MEMO = new WeakMap<SheetObject, string[]>()
