import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  getStudioActiveSequenceVariant,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {usePrism} from '@unseenco/backstage/react'
import React, {useCallback} from 'react'
import BaseItem, {
  RowTag,
} from '@unseenco/backstage/studio/panels/OutlinePanel/BaseItem'
import {VariantIcon} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineIcons'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {useCollapseStateInOutlinePanel} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import ObjectsList from '@unseenco/backstage/studio/panels/OutlinePanel/ObjectsList/ObjectsList'

export const VariantItem: React.FC<{
  depth: number
  sheet: Sheet
  variant: SequenceVariantId
}> = ({sheet, depth, variant}) => {
  const {collapsed, setCollapsed} = useCollapseStateInOutlinePanel({
    type: 'variant',
    sheet,
    variant,
  })

  const selectVariant = useCallback(() => {
    getStudio()!.transaction(({stateEditors}) => {
      setStudioActiveSequenceVariant(sheet.address, variant, stateEditors)
      stateEditors.studio.historic.panels.outline.selection.set([sheet])
    })
  }, [sheet, variant])

  return usePrism(() => {
    const active = getStudioActiveSequenceVariant(sheet.address) === variant
    const sheetSelected = getOutlineSelection().includes(sheet)

    return (
      <BaseItem
        depth={depth}
        select={selectVariant}
        setIsCollapsed={setCollapsed}
        collapsed={collapsed}
        selectionStatus={active && sheetSelected ? 'selected' : 'not-selected'}
        kind="variant"
        active={active}
        icon={<VariantIcon />}
        tooltip={`Variant: ${variant}`}
        end={active ? <RowTag>active</RowTag> : <RowTag dim>variant</RowTag>}
        label={variant}
      >
        <>
          <ObjectsList
            depth={depth + 1}
            sheet={sheet}
            variant={variant}
            key={`objects-${sheet.address.sheetId}-${variant}`}
          />
        </>
      </BaseItem>
    )
  }, [depth, collapsed, sheet, variant, selectVariant])
}
