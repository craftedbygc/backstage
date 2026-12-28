import {usePrism} from '@unseenco/backstage/react'
import {prism, val} from '@unseenco/backstage/dataverse'
import type {SequenceEditorTree_PathLane} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import {readPath} from './editPathProp'
import {addPartAt, removePart} from './pathEdits'
import {
  isPlayheadInClip,
  PART_NAMES,
  partAtPlayhead,
  pathTimeAtPlayhead,
} from './pathLane'

export type PartAtPlayhead = {
  isOnPart: boolean
  /** What `toggle` does. */
  label: string
  /** Why it can't. */
  problem: string | undefined
  /** Adds a point or look key at the playhead, or removes the one that is there. */
  toggle: () => void
}

/** For the buttons and menus of a path row. */
export function usePartAtPlayhead({
  pathObject: obj,
  pathProp,
  sheetObject,
  clip,
  lane,
}: SequenceEditorTree_PathLane): PartAtPlayhead {
  const type = lane === 'points' ? 'point' : 'look'
  const readPart = () => {
    const path = readPath({obj, pathProp})
    return path && partAtPlayhead(sheetObject, clip, path, type)
  }
  // Strings, so that it only renders again when they change
  const deps = [obj, pathProp, sheetObject, clip, type]
  const isOnPart = usePrism(() => !!readPart(), deps)
  const problem = usePrism(() => {
    if (!isPlayheadInClip(sheetObject, clip)) {
      return `Move the playhead into the clip to add a ${PART_NAMES[type]}`
    }
    return type === 'point' &&
      readPart() &&
      readPath({obj, pathProp})!.points.length <= 2
      ? 'A path needs at least two points'
      : undefined
  }, deps)

  return {
    isOnPart,
    label: `${isOnPart ? 'Remove' : 'Add'} ${PART_NAMES[type]} at playhead`,
    problem,
    toggle() {
      if (problem) return
      const pathRef = {obj, pathProp}
      const part = val(prism(readPart))
      if (part) removePart(pathRef, part)
      else {
        const time = val(prism(() => pathTimeAtPlayhead(sheetObject, clip)))
        addPartAt(pathRef, type, time)
      }
    },
  }
}
