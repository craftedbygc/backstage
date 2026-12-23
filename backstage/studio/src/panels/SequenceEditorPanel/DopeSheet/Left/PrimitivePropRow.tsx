import type {SequenceEditorTree_PrimitiveProp} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import {usePrism} from '@unseenco/backstage/react'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useCallback, useContext, useRef, useState} from 'react'
import {graphEditorColors} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/GraphEditor'
import {showPropInDetails} from '@unseenco/backstage/studio/panels/DetailPanel/showPropInDetails'
import {selectSheetObjectUnlessSelected} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/selectSheetObjectInOutline'
import {LeftRow} from './AnyCompositeRow'
import {InUnfoldedClipContext} from './LeftListContext'
import {usePropHighlightMouseEnter} from './usePropHighlightMouseEnter'
import {PropRowKeyframeNav} from './usePropRowKeyframeNav'
import styles from './LeftRow.module.css'

const PrimitivePropRow: React.FC<{
  leaf: SequenceEditorTree_PrimitiveProp
}> = ({leaf}) => {
  const pointerToProp = pointerDeep(
    leaf.sheetObject.propsP,
    leaf.pathToProp,
  ) as Pointer<$IntentionalAny>

  const obj = leaf.sheetObject
  const isInUnfoldedClip = useContext(InUnfoldedClipContext)

  const possibleColor = usePrism(() => {
    const c = leaf.sheetObject.address
    const encodedPathToProp = encodePathToProp(leaf.pathToProp)
    return val(
      getStudio()!.atomP.historic.projects.stateByProjectId[c.projectId]
        .stateBySheetId[c.sheetId].sequenceEditor.selectedPropsByObject[
        c.objectKey
      ][encodedPathToProp],
    )
  }, [leaf])

  const isSelectedRef = useRef<boolean>(false)
  const isSelected = typeof possibleColor === 'string'
  isSelectedRef.current = isSelected

  const toggleSelect = useCallback(() => {
    const c = leaf.sheetObject.address
    getStudio()!.transaction(({stateEditors}) => {
      if (isSelectedRef.current) {
        stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.sequenceEditor.removePropFromGraphEditor(
          {...c, pathToProp: leaf.pathToProp},
        )
      } else {
        stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.sequenceEditor.addPropToGraphEditor(
          {...c, pathToProp: leaf.pathToProp},
        )
        stateEditors.studio.historic.panels.sequenceEditor.graphEditor.setIsOpen(
          {
            isOpen: true,
          },
        )
      }
    })
  }, [leaf])

  const label =
    leaf.propConf.label ?? leaf.pathToProp[leaf.pathToProp.length - 1]

  const [headEl, setHeadEl] = useState<HTMLDivElement | null>(null)

  usePropHighlightMouseEnter(headEl, leaf)

  const onClick = (e: React.MouseEvent) => {
    // Setting a keyframe or stepping to one leaves Details where it is
    if ((e.target as Element).closest('button')) {
      selectSheetObjectUnlessSelected(leaf.sheetObject)
    } else {
      showPropInDetails(leaf.sheetObject, leaf.pathToProp)
    }
  }

  return (
    <LeftRow
      ref={setHeadEl}
      leaf={leaf}
      kind="prop"
      label={label}
      isInGraphEditor={isSelected && !isInUnfoldedClip}
      onClick={onClick}
      acts={
        <>
          <PropRowKeyframeNav
            pointerToProp={pointerToProp}
            obj={obj}
            propConfig={leaf.propConf}
          />
          {/* The graph editor only shows curves of the sequencer's own sheet */}
          {!isInUnfoldedClip && (
            <button
              type="button"
              className={styles.gdotButton}
              data-off={isSelected ? undefined : ''}
              aria-pressed={isSelected}
              aria-label={
                isSelected ? 'Remove from graph editor' : 'Show in graph editor'
              }
              onClick={(e) => {
                e.stopPropagation()
                toggleSelect()
              }}
            >
              <span
                className={styles.gdot}
                style={
                  isSelected
                    ? {
                        background:
                          graphEditorColors[possibleColor ?? '1'].iconColor,
                      }
                    : undefined
                }
              />
            </button>
          )}
        </>
      }
    />
  )
}

export default PrimitivePropRow
