import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {SequenceEditorTree_GsapScrollTriggerChild} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import React, {useState} from 'react'
import {
  libraryOfSheetObject,
  renderGsapListLabel,
} from '@unseenco/backstage/studio/gsap/GsapKindBadge'
import {useGsapSequencerRowElementHighlight} from '@unseenco/backstage/studio/gsap/useGsapSequencerRowElementHighlight'
import {LeftRow} from './AnyCompositeRow'

const GsapScrollTriggerChildLeftRow: React.FC<{
  leaf: SequenceEditorTree_GsapScrollTriggerChild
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
      label={
        <Tooltip content={leaf.displayLabel}>
          <span>
            {renderGsapListLabel(
              'TW',
              leaf.displayLabel,
              libraryOfSheetObject(leaf.sheetObject),
            )}
          </span>
        </Tooltip>
      }
    />
  )
}

export default GsapScrollTriggerChildLeftRow
