import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import React, {useCallback, useEffect, useMemo} from 'react'
import BaseItem, {
  RowOverrideDot,
  RowSharedMark,
  RowTag,
  RowUnsavedDot,
} from '@unseenco/backstage/studio/panels/OutlinePanel/BaseItem'
import {ObjectIcon} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineIcons'
import {usePrism} from '@unseenco/backstage/react'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import type {IContextMenuItem} from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {objectHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/objectHasDivergedFromSavedState'
import {DIVERGED_FROM_SAVED_STATE_TITLE} from '@unseenco/backstage/studio/propEditors/savedStateTitles'
import {getObjectResetMenuItems} from '@unseenco/backstage/studio/propEditors/objectResetMenuItems'
import {describeSharing} from '@unseenco/backstage/studio/utils/sharedProps'
import {openInEditorMenuItems} from '@unseenco/backstage/studio/devServer/openInEditor'
import {
  HighlightedText,
  useOutlineSearchQuery,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearch'
import {getGsapStudioOutlineMenuItems} from '@unseenco/backstage/studio/gsap/gsapOutlineMenuItems'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {val} from '@unseenco/backstage/dataverse'
import {
  copyStatePointer,
  getCopyPasteMenuItems,
  toggleCopyTarget,
} from '@unseenco/backstage/studio/propEditors/copyPasteValues'
import {
  getCreatedObjectMenuItems,
  getVariantMenuItems,
  selectionMenuItemsD,
} from '@unseenco/backstage/studio/panels/OutlinePanel/objectMenuItems'
import {
  clickObjectRow,
  getClickIntent,
  isInMultiSelection,
  registerObjectRow,
  selectRowForMenu,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineMultiSelect'
import {
  getAddClipMenuItems,
  getAddClipTick,
  toggleAddClipTarget,
} from '@unseenco/backstage/studio/sequenceClips/addClipRequest'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {ObjectTickBox} from './ObjectTickBox'
import {
  gsapKindBadgeForSheetObject,
  libraryOfSheetObject,
  renderGsapListLabel,
} from '@unseenco/backstage/studio/gsap/GsapKindBadge'

export const ObjectItem: React.FC<{
  sheetObject: SheetObject
  depth: number
  overrideLabel?: string
  variant: SequenceVariantId
}> = ({sheetObject, depth, overrideLabel, variant}) => {
  const [headerRef, headerNode] = useRefAndState<HTMLDivElement | null>(null)

  const row = useMemo(
    () => ({object: sheetObject, variant}),
    [sheetObject, variant],
  )
  useEffect(
    () => (headerNode ? registerObjectRow(headerNode, row) : undefined),
    [headerNode, row],
  )

  const selectionStatus = usePrism(() => {
    const outlineSelection = getOutlineSelection()
    const activeVariant = getStudioActiveSequenceVariant(
      sheetObject.sheet.address,
    )

    return outlineSelection.includes(sheetObject) && activeVariant === variant
      ? 'selected'
      : 'not-selected'
  }, [sheetObject, variant])

  const hasDivergedFromSavedState = usePrism(
    () => objectHasDivergedFromSavedState(sheetObject),
    [sheetObject],
  )

  const sharedWith = usePrism(
    () => describeSharing(sheetObject.template),
    [sheetObject],
  )

  const tick = usePrism(() => {
    if (!isBackstageLiteStudio()) {
      const addClip = getAddClipTick(sheetObject)
      if (addClip) return {...addClip, toggle: toggleAddClipTarget}
    }
    const s = val(copyStatePointer)
    if (!s || isGsapSheetObjectKey(sheetObject.address.objectKey)) return null
    const isSource = s.source === sheetObject
    return {
      checked: isSource || s.targets.includes(sheetObject),
      disabled: isSource,
      title: isSource
        ? 'Values copied from here'
        : 'Paste values to this object',
      toggle: toggleCopyTarget,
    }
  }, [sheetObject])

  const contextMenuItems = usePrism((): IContextMenuItem[] => {
    const sheetAddress = sheetObject.sheet.address
    const objectKey = sheetObject.address.objectKey
    if (!isBackstageLiteStudio() && isGsapSheetObjectKey(objectKey)) {
      val(gsapStudioRegistryRevisionPointer)
      val(
        sheetObject.template.project.pointers.historic.sheetsById[
          sheetObject.address.sheetId
        ],
      )
    }

    if (isInMultiSelection(row)) return selectionMenuItemsD.getValue()

    return [
      ...(isBackstageLiteStudio()
        ? []
        : [
            ...getGsapStudioOutlineMenuItems(sheetObject),
            ...getAddClipMenuItems(sheetObject, variant),
          ]),
      ...getObjectResetMenuItems(sheetObject, variant),
      ...getCopyPasteMenuItems(sheetObject),
      ...openInEditorMenuItems(sheetAddress.projectId, {
        sheetId: sheetAddress.sheetId,
        objectKey,
      }),
      ...getVariantMenuItems([row]),
      ...getCreatedObjectMenuItems([sheetObject]),
    ]
  }, [sheetObject, variant, row])

  const selectForMenu = useCallback(() => selectRowForMenu(row), [row])
  const [contextMenu] = useContextMenu(headerNode, {
    menuItems: contextMenuItems,
    displayName: 'Outline object',
    disabled: contextMenuItems.length === 0,
    onOpen: selectForMenu,
  })

  const displayName = overrideLabel ?? sheetObject.address.objectKey
  const searchQuery = useOutlineSearchQuery()
  const label = searchQuery ? (
    <HighlightedText text={displayName} query={searchQuery} />
  ) : (
    displayName
  )
  const gsapKind = usePrism(() => {
    if (!isBackstageLiteStudio()) {
      if (isGsapSheetObjectKey(sheetObject.address.objectKey)) {
        val(gsapStudioRegistryRevisionPointer)
        return gsapKindBadgeForSheetObject(sheetObject)
      }
    }
    return null
  }, [sheetObject])

  const typeLabel = usePrism(
    () => sheetObject.template.getTypeLabel(),
    [sheetObject],
  )

  return (
    <>
      {contextMenu}
      <BaseItem
        select={(e) => clickObjectRow(row, getClickIntent(e))}
        label={
          isBackstageLiteStudio()
            ? label
            : renderGsapListLabel(
                gsapKind,
                label,
                libraryOfSheetObject(sheetObject),
              )
        }
        depth={depth}
        selectionStatus={selectionStatus}
        headerRef={headerRef}
        tooltip={`Object: ${sheetObject.address.objectKey}${
          typeLabel ? ` · ${typeLabel}` : ''
        }`}
        icon={
          tick ? (
            <ObjectTickBox
              checked={tick.checked}
              disabled={tick.disabled}
              title={tick.title}
              onToggle={() => tick.toggle(sheetObject)}
            />
          ) : (
            <ObjectIcon />
          )
        }
        end={
          typeLabel ||
          hasDivergedFromSavedState ||
          sharedWith.length > 0 ||
          variant !== DEFAULT_SEQUENCE_VARIANT ? (
            <>
              {typeLabel && <RowTag dim>{typeLabel}</RowTag>}
              {sharedWith.length > 0 && <RowSharedMark sheets={sharedWith} />}
              {variant !== DEFAULT_SEQUENCE_VARIANT && (
                <RowOverrideDot variant={variant} />
              )}
              {hasDivergedFromSavedState && (
                <RowUnsavedDot title={DIVERGED_FROM_SAVED_STATE_TITLE} />
              )}
            </>
          ) : undefined
        }
      />
    </>
  )
}
