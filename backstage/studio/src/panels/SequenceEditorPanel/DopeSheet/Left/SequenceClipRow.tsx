import type {SequenceEditorTree_SequenceClip} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import React from 'react'
import {usePrism} from '@unseenco/backstage/react'
import {renderSequenceClipLabel} from '@unseenco/backstage/studio/gsap/GsapKindBadge'
import {selectSheetObjectInOutline} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {getClipProblem} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {removeClip} from '@unseenco/backstage/studio/sequenceClips/editClips'
import {isWholeSheetKey} from '@unseenco/backstage-shared/utils/wholeSheet'
import {toggleOpenClip} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {pathRefOfClip} from '@unseenco/backstage/studio/paths/pathLane'
import pathStyles from '@unseenco/backstage/studio/paths/PathLanes.module.css'
import {usePathSettingsPopover} from '@unseenco/backstage/studio/paths/usePathSettingsPopover'
import {Gear, Minus} from '@unseenco/backstage/studio/uiComponents/icons'
import PathLaneLeftRow from '@unseenco/backstage/studio/paths/PathLaneLeftRow'
import {virtualRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/rowWindow'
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
  const {source} = clip.clip
  const pathRef = usePrism(
    () => pathRefOfClip(sheetObject, source),
    [sheetObject, source],
  )
  const settings = usePathSettingsPopover(pathRef)
  if (!leaf.shouldRender) return null
  const row = (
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
      acts={
        isWholeSheetKey(source.objectKey) ? (
          <Tooltip content="Remove from sequence">
            <button
              type="button"
              className={pathStyles.add}
              aria-label={`Remove ${displayLabel} from sequence`}
              onClick={(e) => {
                e.stopPropagation()
                removeClip(sheetObject, clip)
              }}
            >
              <Minus />
            </button>
          </Tooltip>
        ) : pathRef ? (
          <Tooltip content="Path settings">
            <button
              type="button"
              className={pathStyles.add}
              aria-label="Path settings"
              aria-expanded={settings.isOpen}
              onClick={(e) => {
                e.stopPropagation()
                settings.toggle(e, e.currentTarget)
              }}
            >
              <Gear />
            </button>
          </Tooltip>
        ) : undefined
      }
      onClick={() => selectSheetObjectInOutline(sheetObject)}
    >
      {leaf.children.length > 0 && (
        <InUnfoldedClipContext.Provider value={true}>
          <ul className={styles.children}>
            {leaf.children.map((child) =>
              child.type === 'pathLane'
                ? virtualRow(child.lane, child, () => (
                    <PathLaneLeftRow leaf={child} />
                  ))
                : decideRowByPropType(child),
            )}
          </ul>
        </InUnfoldedClipContext.Provider>
      )}
    </LeftRow>
  )
  return (
    <>
      {row}
      {settings.node}
    </>
  )
}

export default SequenceClipLeftRow
