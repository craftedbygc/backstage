/** What the rows of an unfolded path clip share. */
import {Atom, val} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {getPathSampler} from '@unseenco/backstage-shared/paths/createPathSampler'
import {listLookKeys} from '@unseenco/backstage-shared/paths/editPath'
import type {
  PathLookTarget,
  PathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
import type {PositionOfObject} from '@unseenco/backstage-shared/paths/createPathLook'
import {positionInValues} from '@unseenco/backstage-shared/sequence/pathOnObject'
import {
  sequenceClipRange,
  sequenceClipSourcePosition,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  findClipSourceObject,
  getClipTimeMap,
} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {pathPropOf} from '@unseenco/backstage-shared/sequence/readPathToPlay'
import type {SequenceClipSource} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {PathPropRef} from './editPathProp'

/** The path prop a clip on `host` plays, if it plays one that is on the page. */
export function pathRefOfClip(
  host: SheetObject,
  source: SequenceClipSource,
): PathPropRef | undefined {
  const pathProp = pathPropOf(source)
  const obj = pathProp && findClipSourceObject(host, source)
  return obj && {obj, pathProp}
}

/** How far along the path's time a clip is at the playhead. Reactive. */
export function pathTimeAtPlayhead(
  host: SheetObject,
  {clip}: SequenceClip,
): number {
  return sequenceClipSourcePosition(
    clip,
    sequenceClipRange(clip, []),
    val(getStudioSequence(host.sheet).positionPrism),
  )
}

/** A point or look key of a path that is being edited. */
export type PathPart = {type: 'point' | 'look'; id: string}

export const PART_NAMES = {point: 'point', look: 'look key'}

/** Times are saved with four digits. */
const ROUNDING = 1e-4

/** The point or look key at a time, give or take `tolerance`. */
export function partAtTime(
  path: PathValue,
  type: PathPart['type'],
  time: number,
  tolerance: number,
): PathPart | undefined {
  const parts =
    type === 'point'
      ? getPathSampler(path).timing.stops.map(({arrive, leave}, i) => ({
          // A closed path ends at its first point
          id: path.points[i % path.points.length].id,
          off: Math.max(arrive - time, time - leave, 0),
        }))
      : listLookKeys(path).map(({key, time: at}) => ({
          id: key.id,
          off: Math.abs(at - time),
        }))
  const [nearest] = parts.sort((a, b) => a.off - b.off)
  return nearest && nearest.off <= Math.max(tolerance, ROUNDING)
    ? {type, id: nearest.id}
    : undefined
}

/**
 * The point or look key a clip is at now: the one within half a frame of the
 * playhead. Reactive.
 */
export function partAtPlayhead(
  host: SheetObject,
  clip: SequenceClip,
  path: PathValue,
  type: PathPart['type'],
): PathPart | undefined {
  if (!isPlayheadInClip(host, clip)) return undefined
  return partAtTime(
    path,
    type,
    pathTimeAtPlayhead(host, clip),
    halfFrame(host) * getClipTimeMap(host, clip).speed,
  )
}

/** Half the time between two frames, on the sequence `host` is in. */
const halfFrame = ({sheet}: SheetObject) =>
  0.5 / getStudioSequence(sheet).subUnitsPerUnit

/** Reactive. */
export function isPlayheadInClip(
  host: SheetObject,
  {clip: {start, duration}}: SequenceClip,
): boolean {
  const position = val(getStudioSequence(host.sheet).positionPrism)
  const margin = halfFrame(host)
  return position >= start - margin && position <= start + duration + margin
}

/** The timeline and the viewport both show and change it. Not saved. */
const selectionA = new Atom<{ref: PathPropRef; part: PathPart} | undefined>(
  undefined,
)

const isSamePath = (a: PathPropRef, b: PathPropRef) =>
  a.obj === b.obj &&
  encodePathToProp(a.pathProp) === encodePathToProp(b.pathProp)

/** Reactive. */
export function getSelectedPart(ref: PathPropRef): PathPart | undefined {
  const selection = val(selectionA.pointer)
  return selection && isSamePath(selection.ref, ref)
    ? selection.part
    : undefined
}

export function selectPart(
  ref: PathPropRef,
  type: PathPart['type'],
  id: string,
): void {
  selectionA.set({ref, part: {type, id}})
}

export const deselectPart = (): void => selectionA.set(undefined)

/** Where the objects on a path's sheet are now. Reactive. */
export const positionsOnSheetOf =
  ({obj}: PathPropRef): PositionOfObject =>
  (objectKey) => {
    const target = val(obj.sheet.objectsP[objectKey as ObjectAddressKey])
    return target && positionInValues(val(val(target.getValues(true))))
  }

/** What a look key looks at, in a word. */
export function nameOfTarget(target: PathLookTarget): string {
  switch (target.type) {
    case 'ahead':
      return 'Ahead'
    case 'point':
      return 'Point'
    case 'angle':
      return 'Angle'
    case 'object': {
      const name = sheetObjectDisplayName(target.key)
      return name.split('/').pop()!.trim()
    }
  }
}
