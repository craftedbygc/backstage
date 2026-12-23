import type {SequenceEditorTree_GsapPart} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import React, {useState} from 'react'
import {useGsapSequencerRowElementHighlight} from '@unseenco/backstage/studio/gsap/useGsapSequencerRowElementHighlight'
import {LeftRow} from './AnyCompositeRow'

/** A read-only line of a tween's inner timing. */
const GsapPartLeftRow: React.FC<{leaf: SequenceEditorTree_GsapPart}> = ({
  leaf,
}) => {
  const [headerEl, setHeaderEl] = useState<HTMLDivElement | null>(null)
  useGsapSequencerRowElementHighlight(headerEl, leaf)

  return (
    <LeftRow
      ref={setHeaderEl}
      leaf={leaf}
      kind="prop"
      mutedLabel
      label={leaf.displayLabel}
    />
  )
}

export default GsapPartLeftRow
