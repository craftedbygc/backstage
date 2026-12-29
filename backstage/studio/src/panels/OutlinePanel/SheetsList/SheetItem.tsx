import type Project from '@unseenco/backstage/projects/Project'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  getOutlineSelection,
  getSheetOfSheetId,
} from '@unseenco/backstage/studio/selectors'
import {usePrism} from '@unseenco/backstage/react'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import {val} from '@unseenco/backstage/dataverse'
import React, {useCallback, useRef} from 'react'
import BaseItem, {
  RowUnsavedDot,
} from '@unseenco/backstage/studio/panels/OutlinePanel/BaseItem'
import {SheetIcon} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineIcons'
import ObjectsList from '@unseenco/backstage/studio/panels/OutlinePanel/ObjectsList/ObjectsList'
import {VariantItem} from '@unseenco/backstage/studio/panels/OutlinePanel/SheetsList/VariantItem'
import {
  shouldShowSequenceVariantsInOutline,
  useCollapseStateInOutlinePanel,
} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {sheetHasDivergedFromSavedState} from '@unseenco/backstage/studio/propEditors/objectHasDivergedFromSavedState'
import {DIVERGED_FROM_SAVED_STATE_TITLE} from '@unseenco/backstage/studio/propEditors/savedStateTitles'
import {
  NewObjectButton,
  useFactoryNames,
  useNewObject,
} from '@unseenco/backstage/studio/panels/OutlinePanel/NewObject'
import {getAddSheetClipMenuItems} from '@unseenco/backstage/studio/sequenceClips/addClipRequest'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {useOutlineSearchQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearch'

export const SheetItem: React.FC<{
  depth: number
  sheetId: string
  project: Project
}> = ({sheetId, depth, project}) => {
  return usePrism(() => {
    const template = val(project.sheetTemplatesP[sheetId])
    if (!template) return <></>

    const sheet = getSheetOfSheetId(project, sheetId)
    if (!sheet) return <></>

    return <SheetItemContent depth={depth} sheet={sheet} />
  }, [depth, sheetId, project])
}

const SheetItemContent: React.FC<{
  depth: number
  sheet: Sheet
}> = ({sheet, depth}) => {
  const {collapsed: storedCollapsed, setCollapsed} =
    useCollapseStateInOutlinePanel(sheet)
  // Searching force-expands so matches are visible.
  const searching = useOutlineSearchQuery() !== ''
  const collapsed = storedCollapsed && !searching

  const setSelectedSheet = useCallback(() => {
    getStudio()!.transaction(({stateEditors}) => {
      stateEditors.studio.historic.panels.outline.selection.set([sheet])
    })
  }, [sheet])

  const [headerRef, headerNode] = useRefAndState<HTMLDivElement | null>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const {
    prompt,
    menuItems,
    isOpen: isNaming,
  } = useNewObject(sheet, useFactoryNames(sheet), addButtonRef)
  const contextMenuItems = [
    ...menuItems,
    ...(isBackstageLiteStudio() ? [] : getAddSheetClipMenuItems(sheet)),
  ]
  const [contextMenu] = useContextMenu(headerNode, {
    menuItems: contextMenuItems,
    displayName: 'Outline sheet',
    disabled: contextMenuItems.length === 0,
  })

  const row = usePrism(() => {
    const selection = getOutlineSelection()
    // These read the whole sheet's state, which changes on every edit.
    const diverged = stableVal(
      'diverged',
      () => sheetHasDivergedFromSavedState(sheet),
      [sheet],
    )
    const variants = stableVal(
      'variants',
      () =>
        shouldShowSequenceVariantsInOutline(sheet)
          ? sheet.template.getSequenceVariants()
          : undefined,
      [sheet],
    )

    return (
      <BaseItem
        depth={depth}
        select={setSelectedSheet}
        setIsCollapsed={setCollapsed}
        collapsed={collapsed}
        tooltip={`Sheet: ${sheet.address.sheetId}`}
        selectionStatus={
          selection.some((s) => s === sheet)
            ? 'selected'
            : selection.some(
                  (s) =>
                    s.type === 'Backstage_SheetObject' && s.sheet === sheet,
                )
              ? 'descendant-is-selected'
              : 'not-selected'
        }
        label={sheet.address.sheetId}
        icon={<SheetIcon />}
        headerRef={headerRef}
        end={
          diverged || menuItems.length > 0 ? (
            <>
              {diverged && (
                <RowUnsavedDot title={DIVERGED_FROM_SAVED_STATE_TITLE} />
              )}
              {menuItems.length > 0 && (
                <NewObjectButton
                  ref={addButtonRef}
                  menuItems={menuItems}
                  isOpen={isNaming}
                />
              )}
            </>
          ) : undefined
        }
      >
        <>
          {variants ? (
            variants.map((variant) => (
              <VariantItem
                key={`variant-${sheet.address.sheetId}-${variant}`}
                depth={depth + 1}
                sheet={sheet}
                variant={variant}
              />
            ))
          ) : (
            <ObjectsList
              depth={depth + 1}
              sheet={sheet}
              variant={DEFAULT_SEQUENCE_VARIANT}
              key={`objects-${sheet.address.sheetId}`}
            />
          )}
        </>
      </BaseItem>
    )
  }, [depth, collapsed, sheet, setSelectedSheet, menuItems, isNaming])

  return (
    <>
      {contextMenu}
      {menuItems.length > 0 && prompt}
      {row}
    </>
  )
}
