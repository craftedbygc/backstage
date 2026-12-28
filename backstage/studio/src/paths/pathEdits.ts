/** Changes to a path that Studio makes in more than one place. */
import {
  addLookKey,
  addPointAtTime,
  removeLookKey,
  removePoint,
} from '@unseenco/backstage-shared/paths/editPath'
import {targetLikeNow} from '@unseenco/backstage-shared/paths/editPathAtTime'
import {editPath} from './editPathProp'
import type {PathPropRef} from './editPathProp'
import {positionsOnSheetOf, selectPart} from './pathLane'
import type {PathPart} from './pathLane'

/** Adds a point where the path is at a time. */
function addPoint(pathRef: PathPropRef, time: number): void {
  editPath(pathRef, (path) => {
    const added = addPointAtTime(path, time)
    selectPart(pathRef, 'point', added.id)
    return added.path
  })
}

/** Adds a look key that keeps looking at what it looks at then. */
function addLookKeyAt(pathRef: PathPropRef, time: number): void {
  editPath(pathRef, (path) => {
    const added = addLookKey(
      path,
      time,
      targetLikeNow('point', path, time, positionsOnSheetOf(pathRef)),
    )
    selectPart(pathRef, 'look', added.id)
    return added.path
  })
}

export const addPartAt = (
  pathRef: PathPropRef,
  type: PathPart['type'],
  time: number,
): void =>
  type === 'point' ? addPoint(pathRef, time) : addLookKeyAt(pathRef, time)

export const removePart = (pathRef: PathPropRef, {type, id}: PathPart): void =>
  editPath(pathRef, (path) =>
    type === 'point' ? removePoint(path, id) : removeLookKey(path, id),
  )
