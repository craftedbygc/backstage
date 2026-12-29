import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {usePrism} from '@unseenco/backstage/react'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import {val} from '@unseenco/backstage/dataverse'
import React, {useMemo} from 'react'
import {ObjectItem} from './ObjectItem'
import {MissingObjectItem} from './MissingObjectItem'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import BaseItem from '@unseenco/backstage/studio/panels/OutlinePanel/BaseItem'
import {FolderIcon} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineIcons'
import {
  buildObjectTree,
  listObjectsIn,
  sortNamespaceEntries,
} from '@unseenco/backstage/studio/panels/OutlinePanel/objectTree'
import {
  isSheetObjectVisibleInOutline,
  useCollapseStateInOutlinePanel,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import type {NamespacedObjects} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {getMissingObjects} from '@unseenco/backstage/studio/utils/createdObjects'
import type {MissingObject} from '@unseenco/backstage/studio/utils/createdObjects'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import {
  useFactoryNames,
  useNewObject,
} from '@unseenco/backstage/studio/panels/OutlinePanel/NewObject'
import {
  getOutlineSearchQuery,
  useOutlineSearchQuery,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearch'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {toggleObjectRows} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineMultiSelect'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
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

    // Studio makes objects on the sheet itself, not on one of its variants.
    const missingObjects = (
      variant === DEFAULT_SEQUENCE_VARIANT ? getMissingObjects(sheet) : []
    ).filter(
      ({objectKey}) => !filterObjects || matchesOutlineQuery(query, objectKey),
    )

    const rootObject = buildObjectTree(
      sheet,
      objects,
      missingObjects,
      !filterObjects,
    )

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
        ([label, {object, missing, nested}]) => {
          return (
            <Namespace
              key={label}
              label={label}
              object={object}
              missing={missing}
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
  missing?: MissingObject
  visualIndentation: number
  path: string[]
  sheet: Sheet
  variant: SequenceVariantId
}) {
  const {nested, label, object, missing, sheet} = props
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
      {missing && (
        <MissingObjectItem
          sheet={sheet}
          missing={missing}
          label={label}
          depth={props.visualIndentation}
        />
      )}
      {nestedChildrenElt && (
        <FolderItem
          sheet={sheet}
          label={label}
          // Only a factory's own folder, at the top, can make more.
          factoryName={props.path.length === 0 ? label : undefined}
          // key necessary for no duplicate keys (next to other React.Fragments)
          key={`baseItem(${label})`}
          depth={props.visualIndentation}
          onCtrlClick={() =>
            toggleObjectRows(
              listObjectsIn(nested!).map((child) => ({
                object: child,
                variant: props.variant,
              })),
            )
          }
          children={nestedChildrenElt}
          collapsed={collapsed && !searching}
          setIsCollapsed={setCollapsed}
        />
      )}
    </React.Fragment>
  )
}

/** A folder of objects. Right-clicking a factory's folder can add to it. */
const FolderItem: React.FC<{
  sheet: Sheet
  label: string
  factoryName: string | undefined
  depth: number
  onCtrlClick: () => void
  children: React.ReactNode
  collapsed: boolean
  setIsCollapsed: (collapsed: boolean) => void
}> = ({sheet, factoryName, ...props}) => {
  const [headerRef, headerNode] = useRefAndState<HTMLDivElement | null>(null)
  const allFactoryNames = useFactoryNames(sheet)
  const factoryNames = useMemo(
    () => allFactoryNames.filter((name) => name === factoryName),
    [allFactoryNames, factoryName],
  )
  const {prompt, menuItems} = useNewObject(sheet, factoryNames, headerRef)
  const [contextMenu] = useContextMenu(headerNode, {
    menuItems,
    displayName: 'Outline folder',
    disabled: menuItems.length === 0,
  })

  return (
    <>
      {contextMenu}
      {menuItems.length > 0 && prompt}
      <BaseItem
        {...props}
        selectionStatus="not-selectable"
        icon={<FolderIcon />}
        headerRef={headerRef}
      />
    </>
  )
}

export default ObjectsList
