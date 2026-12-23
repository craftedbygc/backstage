import type {SequenceEditorTree_SequenceClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import React from 'react'
import {usePrism} from '@unseenco/backstage/react'
import {renderSequenceClipLabel} from '@unseenco/backstage/studio/gsap/GsapKindBadge'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {getClipProblem} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {LeftRow} from './AnyCompositeRow'

const SequenceClipLeftRow: React.FC<{
  leaf: SequenceEditorTree_SequenceClip
}> = ({leaf}) => {
  const {sheetObject, clip, displayLabel} = leaf
  const problem = usePrism(
    () => getClipProblem(sheetObject, clip),
    [sheetObject, clip],
  )
  if (!leaf.shouldRender) return null
  return (
    <LeftRow
      leaf={leaf}
      kind="prop"
      mutedLabel={problem !== undefined}
      label={
        <Tooltip content={problem ?? `Plays ${displayLabel}`}>
          {renderSequenceClipLabel(displayLabel) as React.ReactElement}
        </Tooltip>
      }
      onClick={() => selectSheetObjectInOutline(sheetObject)}
    />
  )
}

export default SequenceClipLeftRow
