import {usePrism} from '@unseenco/backstage/react'
import {LeftRow} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Left/AnyCompositeRow'
import type {SequenceEditorTree_PathLane} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {Tooltip} from '@unseenco/backstage/studio/primitives'
import {Minus, Plus} from '@unseenco/backstage/studio/uiComponents/icons'
import React from 'react'
import {editPath, readPath} from './editPathProp'
import {usePartAtPlayhead} from './usePartAtPlayhead'
import styles from './PathLanes.module.css'

/**
 * The labels of an unfolded path clip's rows, with a button that adds to them, or
 * removes what is at the playhead.
 */
const PathLaneLeftRow: React.FC<{leaf: SequenceEditorTree_PathLane}> = ({
  leaf,
}) => {
  const {pathObject: obj, pathProp, lane} = leaf
  const pathRef = {obj, pathProp}
  const isEven = usePrism(
    () => readPath({obj, pathProp})?.timing === 'even',
    [obj, pathProp],
  )
  const atPlayhead = usePartAtPlayhead(leaf)
  if (!leaf.shouldRender) return null

  return (
    <LeftRow
      leaf={leaf}
      kind="prop"
      label={lane === 'points' ? 'Points' : 'Look'}
      acts={
        <>
          {lane === 'points' && (
            <Tooltip content="Keep one speed all the way. The times of the points are kept for when you turn it off.">
              <button
                type="button"
                className={styles.toggle}
                aria-pressed={isEven}
                onClick={() =>
                  editPath(pathRef, (path) => ({
                    ...path,
                    timing: isEven ? 'points' : 'even',
                  }))
                }
              >
                Even speed
              </button>
            </Tooltip>
          )}
          <Tooltip content={atPlayhead.problem ?? atPlayhead.label}>
            <button
              type="button"
              className={styles.add}
              aria-label={atPlayhead.label}
              // Not `disabled`: then the tooltip couldn't say why
              aria-disabled={atPlayhead.problem ? true : undefined}
              onClick={atPlayhead.toggle}
            >
              {atPlayhead.isOnPart ? <Minus /> : <Plus />}
            </button>
          </Tooltip>
        </>
      }
    />
  )
}

export default PathLaneLeftRow
