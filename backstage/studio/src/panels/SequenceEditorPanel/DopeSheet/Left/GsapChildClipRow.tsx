import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {SequenceEditorTree_GsapChildClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import React, {useState} from 'react'
import {renderGsapListLabel} from '@unseenco/backstage/studio/gsap/GsapKindBadge'
import {useGsapSequencerRowElementHighlight} from '@unseenco/backstage/studio/gsap/useGsapSequencerRowElementHighlight'
import {setCollapsedSheetItem} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/setCollapsedSheetObjectOrCompoundProp'
import {virtualRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'
import {LeftRow} from './AnyCompositeRow'
import GsapPartLeftRow from './GsapPartRow'
import styles from './LeftRow.module.css'

const GsapChildClipLeftRow: React.FC<{
  leaf: SequenceEditorTree_GsapChildClip
}> = ({leaf}) => {
  const [headerEl, setHeaderEl] = useState<HTMLDivElement | null>(null)
  useGsapSequencerRowElementHighlight(headerEl, leaf)

  if (!leaf.shouldRender) return null

  return (
    <LeftRow
      ref={setHeaderEl}
      leaf={leaf}
      kind="prop"
      mutedLabel
      twist={
        leaf.hasParts
          ? {
              isCollapsed: leaf.isCollapsed,
              toggle: () =>
                setCollapsedSheetItem(!leaf.isCollapsed, {
                  sheetAddress: leaf.sheetObject.address,
                  sheetItemKey: leaf.sheetItemKey,
                }),
            }
          : undefined
      }
      label={
        <Tooltip content={leaf.displayLabel}>
          <span>
            {renderGsapListLabel(
              leaf.childId.startsWith('nested_') ? 'TL' : 'TW',
              leaf.displayLabel,
              leaf.parentTrackData.library ?? 'gsap',
            )}
          </span>
        </Tooltip>
      }
    >
      {leaf.children.length > 0 && (
        <ul className={styles.children}>
          {leaf.children.map((part) =>
            virtualRow(part.partId, part, () => (
              <GsapPartLeftRow leaf={part} />
            )),
          )}
        </ul>
      )}
    </LeftRow>
  )
}

export default GsapChildClipLeftRow
