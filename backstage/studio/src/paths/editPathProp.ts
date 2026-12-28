/** Changing the value of a path prop. */
import type {Pointer} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {isPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'

import type {PathEditing} from './PathNumberField'

/** A path prop of a live object. */
export type PathPropRef = {obj: SheetObject; pathProp: PathToProp}

const pointerTo = ({obj, pathProp}: PathPropRef) =>
  pointerDeep(
    obj.propsP as Pointer<$IntentionalAny>,
    pathProp,
  ) as Pointer<$IntentionalAny>

/** The path as it is now. Reactive. */
export function readPath({obj, pathProp}: PathPropRef): PathValue | undefined {
  const value = getDeep(val(obj.getUnsequencedValues()), pathProp)
  return isPathValue(value) ? value : undefined
}

export function setPath(ref: PathPropRef, path: PathValue): void {
  getStudio().transaction(({set}) => set(pointerTo(ref), path))
}

export const setPathTemporarily = (
  ref: PathPropRef,
  path: PathValue,
): CommitOrDiscard =>
  getStudio().tempTransaction(({set}) => set(pointerTo(ref), path))

/** For fields that show a value while it is dragged. */
export const editingOfPath = (ref: PathPropRef): PathEditing => ({
  read: () => readPath(ref),
  setTemporarily: (next) => setPathTemporarily(ref, next),
})

/** Makes one change to the path as it is now, as one undo step. */
export function editPath(
  ref: PathPropRef,
  edit: (path: PathValue) => PathValue,
): void {
  const path = readPath(ref)
  if (path) setPath(ref, edit(path))
}
