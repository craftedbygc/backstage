import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {SequenceEditorTree_GsapChildClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import React, {useState} from 'react'
import {renderGsapListLabel} from '@unseenco/backstage/studio/gsap/GsapKindBadge'
import {useGsapSequencerRowElementHighlight} from '@unseenco/backstage/studio/gsap/useGsapSequencerRowElementHighlight'
import {LeftRow} from './AnyCompositeRow'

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
      label={
        <Tooltip content={leaf.childId}>
          <span>{renderGsapListLabel('TW', leaf.displayLabel)}</span>
        </Tooltip>
      }
    />
  )
}

export default GsapChildClipLeftRow
