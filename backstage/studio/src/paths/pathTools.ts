/**
 * What a viewport needs to draw and edit paths, for extensions such as
 * `@unseenco/backstage/threejs`. They get the maths from here too, so that they
 * don't come with a copy of it.
 */
import type {ISheetObject} from '@unseenco/backstage'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {prism, val} from '@unseenco/backstage/dataverse'
import {directionOf} from '@unseenco/backstage-shared/paths/createPathLook'
import {getPathSampler} from '@unseenco/backstage-shared/paths/createPathSampler'
import {
  bendPath,
  addPointAt,
  addPointAtTime,
  extendPath,
  handlesOf,
  listLookKeys,
  moveHandle,
  movePoint,
  removeLookKey,
  removePoint,
  smoothPoint,
  updateLookKey,
} from '@unseenco/backstage-shared/paths/editPath'
import {
  aimPathAt,
  movePathAt,
} from '@unseenco/backstage-shared/paths/editPathAtTime'
import type {
  PathLookTarget,
  PathValue,
  Vec3,
} from '@unseenco/backstage-shared/paths/pathValue'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {isSheetObject} from '@unseenco/backstage-shared/instanceTypes'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {
  getClipsOfObject,
  getClipsPlayingObject,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {
  findObjectOfClipUse,
  getOpenClip,
} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {listPathProps} from '@unseenco/backstage/studio/sequenceClips/pathSources'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {readPath, setPath, setPathTemporarily} from './editPathProp'
import type {PathPropRef} from './editPathProp'
import {addObjectPicker} from './objectPicking'
import type {ObjectPicker} from './objectPicking'
import {
  deselectPart,
  getSelectedPart,
  pathRefOfClip,
  pathTimeAtPlayhead,
  positionsOnSheetOf,
  selectPart,
} from './pathLane'
import type {PathPart} from './pathLane'

export type {
  ObjectPicker,
  PathPart,
  PathValue,
  PathLookTarget,
  Vec3 as PathVec3,
}

/** A path that is being worked on. */
export type PathInView = {
  /** The same as long as it is the same path. */
  id: string
  path: PathValue
  /** The object a clip moves along it, if there is one. */
  host: ISheetObject | undefined
  /** How far along its time that object is, when the playhead is in the clip. */
  time: number | undefined
  selected: PathPart | undefined
}

/** A path that an object is on at the playhead. */
export type PathUnderObject = PathInView & {time: number}

type Entry = {ref: PathPropRef; host?: SheetObject; clip?: SequenceClip}

const idOf = ({obj, pathProp}: PathPropRef) => {
  const {projectId, sheetId, sheetInstanceId, objectKey} = obj.address
  return JSON.stringify([
    projectId,
    sheetId,
    sheetInstanceId,
    objectKey,
    encodePathToProp(pathProp),
  ])
}

const variantOf = (obj: SheetObject) =>
  getStudioActiveSequenceVariant(obj.sheet.address)

/** The paths that clips move `host` along. */
function pathsPlayedOn(host: SheetObject): Entry[] {
  return getClipsOfObject(host, variantOf(host)).flatMap((clip) => {
    const ref = pathRefOfClip(host, clip.clip.source)
    return ref ? [{ref, host, clip}] : []
  })
}

/** Which clip shows where on the path something is: the one that plays now. */
function findHost(ref: PathPropRef): Entry {
  const id = idOf(ref)
  const played = getClipsPlayingObject(
    ref.obj.template.project,
    ref.obj.address,
  ).flatMap((use) => {
    const host = findObjectOfClipUse(ref.obj, use)
    return host ? pathsPlayedOn(host).filter((e) => idOf(e.ref) === id) : []
  })
  return played.find(isPlaying) ?? played[0] ?? {ref}
}

function isPlaying({host, clip}: Entry): boolean {
  if (!host || !clip) return false
  const position = val(getStudioSequence(host.sheet).positionPrism)
  const {start, duration} = clip.clip
  return position >= start && position <= start + duration
}

/**
 * The paths of what is selected in the outline: an object that has one, or that
 * a clip moves along one. And the path that is unfolded in the sequencer.
 */
const shownD = prism((): PathInView[] => {
  const entries: Entry[] = []
  const open = getOpenClip()
  if (open?.pathProp) {
    const {host, clip, sourceObject: obj, pathProp} = open
    entries.push({ref: {obj, pathProp}, host, clip})
  }
  for (const item of getOutlineSelection()) {
    if (!isSheetObject(item)) continue
    entries.push(
      ...listPathProps(item).map((pathProp) => findHost({obj: item, pathProp})),
      ...pathsPlayedOn(item),
    )
  }
  const shown = new Map<string, PathInView>()
  for (const entry of entries) {
    const id = idOf(entry.ref)
    const existing = shown.get(id)
    const isPlayed = isPlaying(entry)
    if (existing && (existing.time !== undefined || !isPlayed)) continue
    const path = readPath(entry.ref)
    if (path) shown.set(id, toView(entry, path, isPlayed))
  }
  return [...shown.values()]
})

const refs = new WeakMap<PathInView, PathPropRef>()
const refOf = (view: PathInView) => refs.get(view)

function toView(
  {ref, host, clip}: Entry,
  path: PathValue,
  isPlayed: boolean,
): PathInView {
  const view = {
    id: idOf(ref),
    path,
    host: host?.publicApi as ISheetObject | undefined,
    time: host && clip && isPlayed ? pathTimeAtPlayhead(host, clip) : undefined,
    selected: getSelectedPart(ref),
  }
  refs.set(view, ref)
  return view
}

export type PathEdit = {
  /** Shows the path like this, without saving it yet. */
  set: (path: PathValue) => void
  end: (commit: boolean) => void
}

export type PathTools = {
  /** Calls back with the paths to show, now and whenever they change. */
  onPathsInView: (callback: (paths: PathInView[]) => void) => () => void
  /** The path that a clip has an object on now, selected or not. */
  pathUnder: (object: ISheetObject) => PathUnderObject | undefined
  select: (view: PathInView, part: PathPart) => void
  deselect: () => void
  /** Changes a path in one step. */
  change: (view: PathInView, path: PathValue) => void
  /** Changes it bit by bit, such as during a drag, which undoes in one step. */
  edit: (view: PathInView) => PathEdit
  /** Where an object on the path's sheet is. */
  positionOf: (view: PathInView, objectKey: string) => Vec3 | undefined
  /**
   * Adds a view of the scene that objects can be picked in, for a look key.
   * Returns a function that takes it away.
   */
  addObjectPicker: (picker: ObjectPicker) => () => void
  maths: typeof maths
}

const maths = {
  getPathSampler,
  directionOf,
  listLookKeys,
  handlesOf,
  movePoint,
  moveHandle,
  bendPath,
  smoothPoint,
  addPointAt,
  addPointAtTime,
  extendPath,
  removePoint,
  updateLookKey,
  removeLookKey,
  movePathAt,
  aimPathAt,
}

export const createPathTools = (): PathTools => ({
  onPathsInView: (callback) =>
    shownD.onChange(getStudio().ticker, callback, true),
  pathUnder: (object) =>
    prism(() => {
      const host = getStudio().corePrivateAPI!(object)
      const entry = pathsPlayedOn(host).find(isPlaying)
      const path = entry && readPath(entry.ref)
      return path && (toView(entry, path, true) as PathUnderObject)
    }).getValue(),
  select(view, {type, id}) {
    const ref = refOf(view)
    if (ref) selectPart(ref, type, id)
  },
  deselect: deselectPart,
  change(view, path) {
    const ref = refOf(view)
    if (ref) setPath(ref, path)
  },
  edit(view) {
    const ref = refOf(view)
    let temp: ReturnType<typeof setPathTemporarily> | undefined
    return {
      set(path) {
        temp?.discard()
        temp = ref && setPathTemporarily(ref, path)
      },
      end(commit) {
        if (commit) temp?.commit()
        else temp?.discard()
        temp = undefined
      },
    }
  },
  positionOf(view, objectKey) {
    const ref = refOf(view)
    return ref && prism(() => positionsOnSheetOf(ref)(objectKey)).getValue()
  },
  addObjectPicker,
  maths,
})
