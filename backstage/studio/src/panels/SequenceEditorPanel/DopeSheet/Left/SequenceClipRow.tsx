import type {SequenceEditorTree_SequenceClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import React from 'react'
import {usePrism} from '@unseenco/backstage/react'
import {renderSequenceClipLabel} from '@unseenco/backstage/studio/gsap/GsapKindBadge'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {getClipProblem} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {toggleOpenClip} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {LeftRow} from './AnyCompositeRow'
import {InUnfoldedClipContext} from './LeftListContext'
import {decideRowByPropType} from './PropWithChildrenRow'
import styles from './LeftRow.module.css'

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
      twist={
        leaf.canUnfold
          ? {
              isCollapsed: leaf.isCollapsed,
              toggle: () => toggleOpenClip(sheetObject, clip),
            }
          : undefined
      }
      onClick={() => selectSheetObjectInOutline(sheetObject)}
    >
      {leaf.children.length > 0 && (
        <InUnfoldedClipContext.Provider value={true}>
          <ul className={styles.children}>
            {leaf.children.map(decideRowByPropType)}
          </ul>
        </InUnfoldedClipContext.Provider>
      )}
    </LeftRow>
  )
}

export default SequenceClipLeftRow
