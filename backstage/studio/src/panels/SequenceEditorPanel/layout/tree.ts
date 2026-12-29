import type {
  PropTypeConfig,
  PropTypeConfig_AllSimples,
  PropTypeConfig_Compound,
} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {IPropPathToTrackIdTree} from '@unseenco/backstage/sheetObjects/SheetObjectTemplate'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {
  PathToProp,
  SheetAddress,
} from '@unseenco/backstage-shared/utils/addresses'
import type {
  SequenceTrackId,
  StudioSheetItemKey,
} from '@unseenco/backstage-shared/utils/ids'
import {createStudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import type {
  $FixMe,
  $IntentionalAny,
} from '@unseenco/backstage-shared/utils/types'
import {prism, val, pointerToPrism} from '@unseenco/backstage/dataverse'
import logger from '@unseenco/backstage-shared/logger'
import {topStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/rulerConstants'
import {transportStripHeight} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/PlaybackControls/constants'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import type {UnknownValidCompoundProps} from '@unseenco/backstage/propTypes/internals'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {DEFAULT_SEQUENCE_VARIANT} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {
  isSheetPropsObjectKey,
  SHEET_PROPS_DISPLAY_LABEL,
} from '@unseenco/backstage-shared/utils/sheetProps'
import type {
  GsapClipTrack,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {getSequenceStateFromSheet} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import {isGsapClipTrack} from '@unseenco/backstage-shared/sequence/trackData'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'
import {isGsapScrollTriggerSheetObjectKey} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'
import {getAnimationEntryForSheetObject} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {getSequencerFilterQuery} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/sequencerFilter'
import {resolveGsapTimelineChildSequencerLabel} from '@unseenco/backstage-shared/gsap/gsapAnimationLabel'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {scrollTriggerChildInSequenceSpace} from '@unseenco/backstage-shared/gsap/extractScrollTriggerLayout'
import {
  isRegisteredScrollTriggerSheetObject,
  listScrollTriggerEntriesForSheet,
  sheetAddressKey,
} from '@unseenco/backstage-shared/gsap/scrollTriggerRegistry'
import type {AnimationLibraryPart} from '@unseenco/backstage-shared/animationLibraries/types'
import {
  createGsapPartPlacement,
  gsapPartBars,
  readGsapHostParts,
} from '@unseenco/backstage/studio/gsap/gsapClipParts'
import type {
  GsapPartBar,
  GsapPartsHost,
} from '@unseenco/backstage/studio/gsap/gsapClipParts'
import type {GsapTimelineChildClip} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {NamespacedObjects} from '@unseenco/backstage/studio/panels/OutlinePanel/outlinePanelUtils'
import type {SequenceClip} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {
  getClipsOfObject,
  labelOfClipSource,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {
  canUnfoldClip,
  getOpenClip,
} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {buildSequenceEditorNamespaceMap} from './sequenceEditorObjectNamespaces'

/**
 * Base "view model" for each row with common
 * required information such as row heights & depth.
 */
export type SequenceEditorTree_Row<TypeName extends string> = {
  /** type of this row, e.g. `"sheet"` or `"sheetObject"` */
  type: TypeName
  /** Height of just the row in pixels */
  nodeHeight: number
  /** Height of the row + height with children in pixels */
  heightIncludingChildren: number

  /** Visual indentation */
  depth: number
  /** A convenient studio sheet localized identifier for managing presence and ephemeral visual effects. */
  sheetItemKey: StudioSheetItemKey
  /**
   * This is a part of the tree, but it is not rendered at all,
   * and it doesn't contribute to height.
   *
   * In the future, if we have a filtering mechanism like "show only position props",
   * this would not be the place to make false, that node should just not be included
   * in the tree at all, so it doesn't affect aggregate keyframes.
   */
  shouldRender: boolean
  /**
   * Distance in pixels from the top of this row to the row container's top
   * This can be used to help figure out what's being box selected (marquee).
   */
  top: number
  /** Row number (e.g. for correctly styling even / odd alternating styles) */
  n: number
}

export type SequenceEditorTree = SequenceEditorTree_Sheet

export type SequenceEditorTree_SheetChild =
  SequenceEditorTree_SheetObject | SequenceEditorTree_ObjectNamespace

export type SequenceEditorTree_Sheet = SequenceEditorTree_Row<'sheet'> & {
  sheet: Sheet
  isCollapsed: boolean
  children: SequenceEditorTree_SheetChild[]
}

export type SequenceEditorTree_ObjectNamespace =
  SequenceEditorTree_Row<'objectNamespace'> & {
    isCollapsed: boolean
    label: string
    sheetAddress: SheetAddress
    /** Path from the sheet root to this folder (inclusive). */
    namespacePath: string[]
    children: SequenceEditorTree_SheetChild[]
  }

type SequenceEditorTree_SheetObjectInlineGsapClip = {
  trackId: SequenceTrackId
  trackData: GsapClipTrack
  displayLabel: string
  isCollapsed: boolean
  /** It is a tween with inner timing, which it unfolds to instead of children. */
  hasParts: boolean
}

type SequenceEditorTree_SheetObjectInlineGsapScrollTrigger = {
  scrollTriggerId: string
  layout: {start: number; duration: number}
  kind: 'tween' | 'timeline'
  animationSpanSeconds: number
  displayLabel: string
  isCollapsed: boolean
}

export type SequenceEditorTree_SheetObject =
  SequenceEditorTree_Row<'sheetObject'> & {
    isCollapsed: boolean
    sheetObject: SheetObject
    /** When set, used instead of `objectKey` in the sequence editor left column. */
    displayLabel?: string
    /**
     * GSAP proxy objects show their parent clip bar on this row instead of a nested
     * `gsapClipTrack` row with a duplicate label.
     */
    gsapClip?: SequenceEditorTree_SheetObjectInlineGsapClip
    /**
     * ScrollTrigger proxies show a read-only bar on this row (same pattern as GSAP clips).
     */
    gsapScrollTrigger?: SequenceEditorTree_SheetObjectInlineGsapScrollTrigger
    children: Array<
      | SequenceEditorTree_PropWithChildren
      | SequenceEditorTree_PrimitiveProp
      | SequenceEditorTree_SequenceClip
      | SequenceEditorTree_GsapClipTrack
      | SequenceEditorTree_GsapChildClip
      | SequenceEditorTree_GsapPart
      | SequenceEditorTree_GsapScrollTriggerChild
    >
  }

export type SequenceEditorTree_PropWithChildren =
  SequenceEditorTree_Row<'propWithChildren'> & {
    isCollapsed: boolean
    sheetObject: SheetObject
    propConf: PropTypeConfig_Compound<UnknownValidCompoundProps>
    pathToProp: PathToProp
    children: Array<
      SequenceEditorTree_PropWithChildren | SequenceEditorTree_PrimitiveProp
    >
    trackMapping: IPropPathToTrackIdTree
  }

export type SequenceEditorTree_PrimitiveProp =
  SequenceEditorTree_Row<'primitiveProp'> & {
    sheetObject: SheetObject
    pathToProp: PathToProp
    trackId: SequenceTrackId
    propConf: PropTypeConfig_AllSimples
  }

/** An animation clip: another object's keyframes, played on this one. */
export type SequenceEditorTree_SequenceClip =
  SequenceEditorTree_Row<'sequenceClip'> & {
    sheetObject: SheetObject
    clip: SequenceClip
    displayLabel: string
    /** Whether its source's rows can show under it. See `openClip.ts`. */
    canUnfold: boolean
    isCollapsed: boolean
    /** The source's, on its own sheet, or the lanes of a path. Only made when unfolded. */
    children: Array<
      | SequenceEditorTree_PropWithChildren
      | SequenceEditorTree_PrimitiveProp
      | SequenceEditorTree_PathLane
    >
  }

/** Under a clip that moves its object along a path: when it is where, or its look. */
export type SequenceEditorTree_PathLane = SequenceEditorTree_Row<'pathLane'> & {
  /** The object the clip is on. */
  sheetObject: SheetObject
  clip: SequenceClip
  lane: 'points' | 'look'
  pathObject: SheetObject
  pathProp: PathToProp
}

export type SequenceEditorTree_GsapClipTrack =
  SequenceEditorTree_Row<'gsapClipTrack'> & {
    isCollapsed: boolean
    sheetObject: SheetObject
    trackId: SequenceTrackId
    trackData: GsapClipTrack
    displayLabel: string
    /** See {@link SequenceEditorTree_GsapPart}. Its rows are only made when unfolded. */
    hasParts: boolean
    children: Array<
      SequenceEditorTree_GsapChildClip | SequenceEditorTree_GsapPart
    >
  }

export type SequenceEditorTree_GsapChildClip =
  SequenceEditorTree_Row<'gsapChildClip'> & {
    sheetObject: SheetObject
    parentTrackId: SequenceTrackId
    parentTrackData: GsapClipTrack
    childId: string
    childData: GsapTimelineChildClip
    displayLabel: string
    isCollapsed: boolean
    /** See {@link SequenceEditorTree_GsapPart}. Its rows are only made when unfolded. */
    hasParts: boolean
    children: SequenceEditorTree_GsapPart[]
  }

/**
 * Read-only: one line of a tween's inner timing, such as a staggered target or a
 * property with keyframes. Read from the live animation, never saved.
 */
export type SequenceEditorTree_GsapPart = SequenceEditorTree_Row<'gsapPart'> & {
  sheetObject: SheetObject
  partId: string
  displayLabel: string
  /** What it animates, when that is one thing. */
  target?: unknown
  /** On the sequence. */
  bars: GsapPartBar[]
}

export type SequenceEditorTree_GsapScrollTriggerTrack =
  SequenceEditorTree_Row<'gsapScrollTriggerTrack'> & {
    isCollapsed: boolean
    sheetObject: SheetObject
    scrollTriggerId: string
    layout: {start: number; duration: number}
    kind: 'tween' | 'timeline'
    animationSpanSeconds: number
    displayLabel: string
    children: SequenceEditorTree_GsapScrollTriggerChild[]
  }

export type SequenceEditorTree_GsapScrollTriggerChild =
  SequenceEditorTree_Row<'gsapScrollTriggerChild'> & {
    sheetObject: SheetObject
    scrollTriggerId: string
    parentLayout: {start: number; duration: number}
    childId: string
    displayLabel: string
    layout: {start: number; duration: number}
  }

export type SequenceEditorTree_AllRowTypes =
  | SequenceEditorTree_Sheet
  | SequenceEditorTree_ObjectNamespace
  | SequenceEditorTree_SheetObject
  | SequenceEditorTree_PropWithChildren
  | SequenceEditorTree_PrimitiveProp
  | SequenceEditorTree_SequenceClip
  | SequenceEditorTree_PathLane
  | SequenceEditorTree_GsapClipTrack
  | SequenceEditorTree_GsapChildClip
  | SequenceEditorTree_GsapPart
  | SequenceEditorTree_GsapScrollTriggerTrack
  | SequenceEditorTree_GsapScrollTriggerChild

/** Flatten sheet-level tree children into sheet object rows (namespace folders expanded). */
export function collectSheetObjectsFromSheetChildren(
  children: SequenceEditorTree_SheetChild[],
): SequenceEditorTree_SheetObject[] {
  const result: SequenceEditorTree_SheetObject[] = []
  for (const child of children) {
    if (child.type === 'sheetObject') {
      result.push(child)
    } else {
      result.push(...collectSheetObjectsFromSheetChildren(child.children))
    }
  }
  return result
}

/** A track row (`--studio-track-row` on the boards). */
const HEIGHT_OF_ANY_TITLE = 26
/** Room for the graph of a path's speed. */
const HEIGHT_OF_PATH_POINTS = 40

/** The parts of a stagger can run into the hundreds. */
const MAX_PART_ROWS = 20

/** A list of rows that a `Row` can be added to, whatever else it holds. */
type RowsOf<Row> = {push: (row: Row) => unknown}
type PropRows = RowsOf<
  SequenceEditorTree_PropWithChildren | SequenceEditorTree_PrimitiveProp
>

/** Whether a proxy object's chevron folds the clip on its row, not the object. */
export function sheetObjectRowFoldsItsClip({
  gsapClip,
}: Pick<SequenceEditorTree_SheetObject, 'gsapClip'>): boolean {
  return (
    !!gsapClip &&
    (gsapClip.hasParts ||
      (gsapClip.trackData.timelineChildren?.length ?? 0) > 0)
  )
}

/**
 * Must run inside prism()
 */
export const calculateSequenceEditorTree = (
  sheet: Sheet,
  studio: Studio,
): SequenceEditorTree => {
  prism.ensurePrism()
  val(gsapStudioRegistryRevisionPointer)
  // Name filter: objects/folders that don't match are left out of the tree
  // (and so out of the heights), folders on the way to a match are forced open.
  const filterQuery = getSequencerFilterQuery()
  const filtering = filterQuery !== ''
  const sheetPropsObject = sheet.getSheetPropsObject()
  const showSheetRow = Boolean(
    sheetPropsObject && sheetObjectHasSequenceEditorContent(sheetPropsObject),
  )

  let topSoFar =
    transportStripHeight +
    topStripHeight +
    (showSheetRow ? HEIGHT_OF_ANY_TITLE : 0)
  let nSoFar = 0

  const collapsableItemSetP =
    studio.atomP.ahistoric.projects.stateByProjectId[sheet.address.projectId]
      .stateBySheetId[sheet.address.sheetId].sequence.collapsableItems

  const activeSequenceVariant = getStudioActiveSequenceVariant(sheet.address)

  const isCollapsedP =
    collapsableItemSetP.byId[createStudioSheetItemKey.forSheet()].isCollapsed
  const isCollapsed = pointerToPrism(isCollapsedP).getValue() ?? false

  const tree: SequenceEditorTree = {
    type: 'sheet',
    isCollapsed,
    sheet,
    children: [],
    sheetItemKey: createStudioSheetItemKey.forSheet(),
    shouldRender: showSheetRow,
    top: transportStripHeight + topStripHeight,
    depth: 0,
    n: nSoFar,
    nodeHeight: showSheetRow ? HEIGHT_OF_ANY_TITLE : 0,
    heightIncludingChildren: -1, // calculated below
  }

  if (showSheetRow) {
    nSoFar += 1
  }

  const objectsForNamespace: SheetObject[] = []
  for (const sheetObject of Object.values(val(sheet.objectsP))) {
    if (
      sheetObject &&
      !isSheetPropsObjectKey(sheetObject.address.objectKey) &&
      sheetObjectHasSequenceEditorContent(sheetObject)
    ) {
      objectsForNamespace.push(sheetObject)
    }
  }
  const namespaceRoot = buildSequenceEditorNamespaceMap(objectsForNamespace)
  const treeChildrenShouldRender = showSheetRow ? !isCollapsed : true
  const treeChildDepth = showSheetRow ? tree.depth + 1 : tree.depth

  if (
    showSheetRow &&
    sheetPropsObject &&
    (!filtering || matchesOutlineQuery(filterQuery, sheet.address.sheetId))
  ) {
    addObject(
      sheetPropsObject,
      tree.children,
      treeChildDepth,
      treeChildrenShouldRender,
      {displayLabel: SHEET_PROPS_DISPLAY_LABEL},
    )
  }

  if (!isBackstageLiteStudio()) {
    // The clips of other sheets, which no object has
    const host = sheet.getWholeSheetObject()
    const clips = host ? sequenceClipsForTreeRow(host) : []
    if (
      host &&
      clips.length > 0 &&
      (!filtering ||
        clips.some(({clip}) =>
          matchesOutlineQuery(filterQuery, labelOfClipSource(clip.source)),
        ))
    ) {
      addObject(host, tree.children, treeChildDepth, treeChildrenShouldRender, {
        displayLabel: 'Sheets',
      })
    }
  }

  appendNamespacedObjectsToTree(
    namespaceRoot,
    [],
    tree.children,
    treeChildDepth,
    treeChildrenShouldRender,
  )
  tree.heightIncludingChildren = topSoFar - tree.top

  function sequenceVariantForObject(sheetObject: SheetObject) {
    return isSheetPropsObjectKey(sheetObject.address.objectKey)
      ? DEFAULT_SEQUENCE_VARIANT
      : activeSequenceVariant
  }

  function readHistoricSheetStateForObject(sheetObject: SheetObject) {
    return val(
      studio.atomP.historic.coreByProject[sheetObject.address.projectId]
        .sheetsById[sheetObject.address.sheetId],
    )
  }

  /**
   * Orphan GSAP clip rows need historic track data; plain prop-keyframed objects do not.
   */
  function gsapClipEntriesForTreeRow(
    sheetObject: SheetObject,
    trackSetups: Record<string, unknown>,
  ) {
    const sequenceVariant = sequenceVariantForObject(sheetObject)
    if (
      isGsapSheetObjectKey(sheetObject.address.objectKey) ||
      Object.keys(trackSetups).length === 0
    ) {
      return listGsapClipTracksForObject(
        readHistoricSheetStateForObject(sheetObject),
        sheetObject,
        sequenceVariant,
      )
    }
    return []
  }

  function sequenceClipsForTreeRow(sheetObject: SheetObject) {
    return getClipsOfObject(sheetObject, sequenceVariantForObject(sheetObject))
  }

  function sheetObjectHasSequenceEditorContent(
    sheetObject: SheetObject,
  ): boolean {
    const trackSetups = val(
      sheetObject.template.getMapOfValidSequenceTracks_forStudio(
        sequenceVariantForObject(sheetObject),
      ),
    )
    if (Object.keys(trackSetups).length > 0) {
      return true
    }
    if (isRegisteredScrollTriggerSheetObject(sheetObject)) {
      return true
    }
    if (sequenceClipsForTreeRow(sheetObject).length > 0) {
      return true
    }
    const gsapClipEntries = gsapClipEntriesForTreeRow(sheetObject, trackSetups)
    return gsapClipEntries.length > 0
  }

  function appendNamespacedObjectsToTree(
    map: NamespacedObjects,
    parentPath: string[],
    arrayOfChildren: SequenceEditorTree_SheetChild[],
    level: number,
    shouldRender: boolean,
    /** An ancestor folder matched the filter, so everything inside shows. */
    showAll = false,
  ) {
    for (const [label, {object, nested}] of map.entries()) {
      if (object && objectPassesFilter(object, showAll)) {
        addObject(object, arrayOfChildren, level, shouldRender, {
          displayLabel: label,
        })
      }
      if (nested) {
        const nestedShowAll = showAll || folderMatchesFilter(label)
        if (!namespaceHasVisibleObject(nested, nestedShowAll)) continue
        addObjectNamespaceFolder(
          label,
          [...parentPath, label],
          nested,
          arrayOfChildren,
          level,
          shouldRender,
          nestedShowAll,
        )
      }
    }
  }

  function objectPassesFilter(object: SheetObject, showAll: boolean): boolean {
    return (
      !filtering ||
      showAll ||
      matchesOutlineQuery(filterQuery, object.address.objectKey)
    )
  }

  function folderMatchesFilter(label: string): boolean {
    return filtering && matchesOutlineQuery(filterQuery, label)
  }

  function namespaceHasVisibleObject(
    map: NamespacedObjects,
    showAll: boolean,
  ): boolean {
    for (const [label, {object, nested}] of map.entries()) {
      if (object && objectPassesFilter(object, showAll)) return true
      if (
        nested &&
        namespaceHasVisibleObject(nested, showAll || folderMatchesFilter(label))
      ) {
        return true
      }
    }
    return false
  }

  function addObjectNamespaceFolder(
    label: string,
    namespacePath: string[],
    nested: NamespacedObjects,
    arrayOfChildren: SequenceEditorTree_SheetChild[],
    level: number,
    shouldRender: boolean,
    showAll: boolean,
  ) {
    const isCollapsedP =
      collapsableItemSetP.byId[
        createStudioSheetItemKey.forObjectNamespaceFolder(
          sheet.address.sheetId,
          namespacePath,
        )
      ].isCollapsed
    // While filtering, folders are held open so matches are visible.
    const folderIsCollapsed =
      !filtering && (pointerToPrism(isCollapsedP).getValue() ?? false)

    const row: SequenceEditorTree_ObjectNamespace = {
      type: 'objectNamespace',
      isCollapsed: folderIsCollapsed,
      label,
      sheetAddress: {
        projectId: sheet.address.projectId,
        sheetId: sheet.address.sheetId,
        sheetInstanceId: sheet.address.sheetInstanceId,
      },
      namespacePath,
      sheetItemKey: createStudioSheetItemKey.forObjectNamespaceFolder(
        sheet.address.sheetId,
        namespacePath,
      ),
      shouldRender,
      top: topSoFar,
      children: [],
      depth: level,
      n: nSoFar,
      nodeHeight: shouldRender ? HEIGHT_OF_ANY_TITLE : 0,
      heightIncludingChildren: -1,
    }
    arrayOfChildren.push(row)

    if (shouldRender) {
      nSoFar += 1
      topSoFar += row.nodeHeight
    }

    appendNamespacedObjectsToTree(
      nested,
      namespacePath,
      row.children,
      level + 1,
      shouldRender && !folderIsCollapsed,
      showAll,
    )

    row.heightIncludingChildren = topSoFar - row.top
  }

  function addObject(
    sheetObject: SheetObject,
    arrayOfChildren: SequenceEditorTree_SheetChild[],
    level: number,
    shouldRender: boolean,
    options?: {displayLabel?: string},
  ) {
    const trackSetups = val(
      sheetObject.template.getMapOfValidSequenceTracks_forStudio(
        isSheetPropsObjectKey(sheetObject.address.objectKey)
          ? DEFAULT_SEQUENCE_VARIANT
          : activeSequenceVariant,
      ),
    )
    const objectConfig = val(sheetObject.template.configPointer)

    const gsapClipEntries = gsapClipEntriesForTreeRow(sheetObject, trackSetups)

    const isCollapsedP =
      collapsableItemSetP.byId[
        createStudioSheetItemKey.forSheetObject(sheetObject)
      ].isCollapsed
    const isCollapsed = pointerToPrism(isCollapsedP).getValue() ?? false

    const row: SequenceEditorTree_SheetObject = {
      type: 'sheetObject',
      isCollapsed,
      sheetItemKey: createStudioSheetItemKey.forSheetObject(sheetObject),
      shouldRender,
      top: topSoFar,
      children: [],
      depth: level,
      n: nSoFar,
      sheetObject: sheetObject,
      displayLabel: options?.displayLabel,
      nodeHeight: shouldRender ? HEIGHT_OF_ANY_TITLE : 0,
      heightIncludingChildren: -1, // calculated below
    }
    arrayOfChildren.push(row)

    if (shouldRender) {
      nSoFar += 1
      topSoFar += row.nodeHeight
    }

    if (isGsapScrollTriggerSheetObjectKey(sheetObject.address.objectKey)) {
      attachInlineGsapScrollTriggerToSheetObject(
        sheetObject,
        row,
        level + 1,
        shouldRender && !isCollapsed,
      )
      row.heightIncludingChildren = topSoFar - row.top
      return
    }

    addProps(
      sheetObject,
      trackSetups,
      [],
      objectConfig,
      row.children,
      level + 1,
      shouldRender && !isCollapsed,
    )

    addSequenceClipRows(
      sheetObject,
      row.children,
      level + 1,
      shouldRender && !isCollapsed,
    )

    const isGsapProxy = isGsapSheetObjectKey(sheetObject.address.objectKey)
    const gsapClipsForSeparateRows: Array<{
      trackId: SequenceTrackId
      trackData: GsapClipTrack
    }> = []

    if (isGsapProxy && gsapClipEntries.length > 0) {
      const [firstClip, ...restClips] = gsapClipEntries
      attachInlineGsapClipToSheetObject(
        sheetObject,
        firstClip,
        row,
        level + 1,
        shouldRender && !isCollapsed,
      )
      gsapClipsForSeparateRows.push(...restClips)
    } else {
      gsapClipsForSeparateRows.push(...gsapClipEntries)
    }

    addGsapClipTrackRows(
      sheetObject,
      gsapClipsForSeparateRows,
      row.children,
      level + 2,
      shouldRender && !isCollapsed,
    )

    row.heightIncludingChildren = topSoFar - row.top
  }

  function attachInlineGsapClipToSheetObject(
    sheetObject: SheetObject,
    clip: {trackId: SequenceTrackId; trackData: GsapClipTrack},
    sheetObjectRow: SequenceEditorTree_SheetObject,
    childLevel: number,
    shouldRenderChildren: boolean,
  ) {
    const {trackId, trackData} = clip
    const entry = getAnimationEntryForSheetObject(sheetObject)
    const displayLabel =
      sheetObjectRow.displayLabel ?? entry?.label ?? trackData.gsapAnimationId
    const parts = readGsapHostParts({clip: trackData}, entry)
    const clipIsCollapsed = isGsapHostCollapsed(
      createStudioSheetItemKey.forSheetObjectGsapClipTrack(
        sheetObject,
        trackId,
      ),
      parts,
    )

    sheetObjectRow.gsapClip = {
      trackId,
      trackData,
      displayLabel,
      isCollapsed: clipIsCollapsed,
      hasParts: parts.length > 0,
    }

    addRowsInsideGsapClip(
      sheetObject,
      clip,
      parts,
      sheetObjectRow.children,
      childLevel,
      shouldRenderChildren && !clipIsCollapsed,
    )
  }

  /** Inner timing starts out folded, unlike the children of a timeline. */
  function isGsapHostCollapsed(
    sheetItemKey: StudioSheetItemKey,
    parts: ReadonlyArray<AnimationLibraryPart>,
  ): boolean {
    return (
      pointerToPrism(
        collapsableItemSetP.byId[sheetItemKey].isCollapsed,
      ).getValue() ?? parts.length > 0
    )
  }

  /** The children of a timeline, or the parts of a tween. */
  function addRowsInsideGsapClip(
    sheetObject: SheetObject,
    {trackId, trackData}: {trackId: SequenceTrackId; trackData: GsapClipTrack},
    parts: ReadonlyArray<AnimationLibraryPart>,
    arrayOfChildren: RowsOf<
      SequenceEditorTree_GsapChildClip | SequenceEditorTree_GsapPart
    >,
    level: number,
    shouldRender: boolean,
  ) {
    const entry = getAnimationEntryForSheetObject(sheetObject)
    for (const childData of trackData.timelineChildren ?? []) {
      const childParts = readGsapHostParts(
        {clip: trackData, child: childData},
        entry,
      )
      const sheetItemKey = createStudioSheetItemKey.forSheetObjectGsapChildClip(
        sheetObject,
        trackId,
        childData.childId,
      )
      const childRow: SequenceEditorTree_GsapChildClip = {
        type: 'gsapChildClip',
        depth: level,
        sheetItemKey,
        sheetObject,
        parentTrackId: trackId,
        parentTrackData: trackData,
        childId: childData.childId,
        childData,
        displayLabel: resolveGsapTimelineChildSequencerLabel(entry, childData),
        isCollapsed: isGsapHostCollapsed(sheetItemKey, childParts),
        hasParts: childParts.length > 0,
        children: [],
        shouldRender,
        top: topSoFar,
        nodeHeight: shouldRender ? HEIGHT_OF_ANY_TITLE : 0,
        heightIncludingChildren: -1,
        n: nSoFar,
      }
      arrayOfChildren.push(childRow)
      if (shouldRender) {
        nSoFar += 1
        topSoFar += childRow.nodeHeight
      }
      addGsapPartRows(
        sheetObject,
        trackId,
        {clip: trackData, child: childData},
        childParts,
        childRow.children,
        level + 1,
        shouldRender && !childRow.isCollapsed,
      )
      childRow.heightIncludingChildren = topSoFar - childRow.top
    }
    addGsapPartRows(
      sheetObject,
      trackId,
      {clip: trackData},
      parts,
      arrayOfChildren,
      level,
      shouldRender,
    )
  }

  function addGsapPartRows(
    sheetObject: SheetObject,
    trackId: SequenceTrackId,
    host: GsapPartsHost,
    parts: ReadonlyArray<AnimationLibraryPart>,
    arrayOfChildren: RowsOf<SequenceEditorTree_GsapPart>,
    level: number,
    shouldRender: boolean,
  ) {
    const entry = getAnimationEntryForSheetObject(sheetObject)
    if (!shouldRender || parts.length === 0 || !entry) return

    const addRow = (
      row: Pick<
        SequenceEditorTree_GsapPart,
        'partId' | 'displayLabel' | 'target' | 'bars'
      >,
    ) => {
      arrayOfChildren.push({
        ...row,
        type: 'gsapPart',
        sheetObject,
        depth: level,
        sheetItemKey: createStudioSheetItemKey.forSheetObjectGsapPart(
          sheetObject,
          trackId,
          host.child?.childId,
          row.partId,
        ),
        shouldRender: true,
        top: topSoFar,
        nodeHeight: HEIGHT_OF_ANY_TITLE,
        heightIncludingChildren: HEIGHT_OF_ANY_TITLE,
        n: nSoFar,
      })
      nSoFar += 1
      topSoFar += HEIGHT_OF_ANY_TITLE
    }

    const toSequence = createGsapPartPlacement(host, entry)
    for (const part of parts.slice(0, MAX_PART_ROWS)) {
      addRow({
        partId: part.partId,
        displayLabel: part.label,
        target: part.target,
        bars: gsapPartBars(part, host.clip, toSequence),
      })
    }
    const hiddenCount = parts.length - MAX_PART_ROWS
    if (hiddenCount > 0) {
      addRow({partId: 'more', displayLabel: `+${hiddenCount} more`, bars: []})
    }
  }

  function listGsapClipTracksForObject(
    sheetState: SheetState_Historic | undefined,
    sheetObject: SheetObject,
    sequenceVariant: SequenceVariantId,
  ): Array<{trackId: SequenceTrackId; trackData: GsapClipTrack}> {
    if (!sheetState) return []
    const tracksOfObject = getSequenceStateFromSheet(
      sheetState,
      sequenceVariant,
    )?.tracksByObject[sheetObject.address.objectKey]
    if (!tracksOfObject) return []

    const linkedTrackIds = new Set(
      Object.values(tracksOfObject.trackIdByPropPath),
    )

    const entries: Array<{trackId: SequenceTrackId; trackData: GsapClipTrack}> =
      []
    for (const [trackId, trackData] of Object.entries(
      tracksOfObject.trackData,
    )) {
      if (linkedTrackIds.has(trackId)) continue
      if (!trackData || !isGsapClipTrack(trackData)) continue
      entries.push({trackId, trackData})
    }
    entries.sort((a, b) => a.trackData.start - b.trackData.start)
    return entries
  }

  function findScrollTriggerEntryForObject(
    sheetObject: SheetObject,
  ): ReturnType<typeof listScrollTriggerEntriesForSheet>[number] | undefined {
    const key = sheetAddressKey(sheetObject.address)
    for (const entry of listScrollTriggerEntriesForSheet(key)) {
      if (
        entry.sheetObject?.address.objectKey === sheetObject.address.objectKey
      ) {
        return entry
      }
    }
    return undefined
  }

  function attachInlineGsapScrollTriggerToSheetObject(
    sheetObject: SheetObject,
    sheetObjectRow: SequenceEditorTree_SheetObject,
    childLevel: number,
    shouldRenderChildren: boolean,
  ) {
    const entry = findScrollTriggerEntryForObject(sheetObject)
    if (!entry) return

    const isCollapsedP =
      collapsableItemSetP.byId[
        createStudioSheetItemKey.forSheetObjectGsapScrollTriggerTrack(
          sheetObject,
          entry.id,
        )
      ].isCollapsed
    const stIsCollapsed = pointerToPrism(isCollapsedP).getValue() ?? false

    sheetObjectRow.displayLabel = sheetObjectRow.displayLabel ?? entry.label
    sheetObjectRow.gsapScrollTrigger = {
      scrollTriggerId: entry.id,
      layout: entry.layout,
      kind: entry.kind,
      animationSpanSeconds: entry.animationSpanSeconds,
      displayLabel: entry.label,
      isCollapsed: stIsCollapsed,
    }

    if (entry.kind !== 'timeline' || entry.timelineChildren.length === 0) {
      return
    }

    for (const childData of entry.timelineChildren) {
      const childRow: SequenceEditorTree_GsapScrollTriggerChild = {
        type: 'gsapScrollTriggerChild',
        depth: childLevel,
        sheetItemKey:
          createStudioSheetItemKey.forSheetObjectGsapScrollTriggerChild(
            sheetObject,
            entry.id,
            childData.childId,
          ),
        sheetObject,
        scrollTriggerId: entry.id,
        parentLayout: entry.layout,
        childId: childData.childId,
        displayLabel: childData.label,
        layout: scrollTriggerChildInSequenceSpace(
          entry.layout.start,
          entry.layout.duration,
          entry.animationSpanSeconds,
          childData,
        ),
        shouldRender: shouldRenderChildren && !stIsCollapsed,
        top: topSoFar,
        nodeHeight:
          shouldRenderChildren && !stIsCollapsed ? HEIGHT_OF_ANY_TITLE : 0,
        heightIncludingChildren:
          shouldRenderChildren && !stIsCollapsed ? HEIGHT_OF_ANY_TITLE : 0,
        n: nSoFar,
      }
      sheetObjectRow.children.push(childRow)
      if (shouldRenderChildren && !stIsCollapsed) {
        nSoFar += 1
        topSoFar += childRow.nodeHeight
      }
    }
  }

  function addSequenceClipRows(
    sheetObject: SheetObject,
    arrayOfChildren: RowsOf<SequenceEditorTree_SequenceClip>,
    level: number,
    shouldRender: boolean,
  ) {
    for (const clip of sequenceClipsForTreeRow(sheetObject)) {
      const openNow = getOpenClip()
      const open =
        openNow?.host === sheetObject && openNow.clip.trackId === clip.trackId
          ? openNow
          : undefined
      const sourceObject = open?.sourceObject
      const row: SequenceEditorTree_SequenceClip = {
        type: 'sequenceClip',
        depth: level,
        sheetItemKey: createStudioSheetItemKey.forSheetObjectSequenceClip(
          sheetObject,
          clip.trackId,
        ),
        sheetObject,
        clip,
        displayLabel: labelOfClipSource(clip.clip.source),
        canUnfold: canUnfoldClip(sheetObject, clip.clip.source),
        isCollapsed: !sourceObject,
        children: [],
        shouldRender,
        top: topSoFar,
        nodeHeight: shouldRender ? HEIGHT_OF_ANY_TITLE : 0,
        heightIncludingChildren: -1,
        n: nSoFar,
      }
      arrayOfChildren.push(row)
      if (shouldRender) {
        nSoFar += 1
        topSoFar += row.nodeHeight
      }
      if (open?.pathProp) {
        for (const lane of ['points', 'look'] as const) {
          const height =
            lane === 'points' ? HEIGHT_OF_PATH_POINTS : HEIGHT_OF_ANY_TITLE
          row.children.push({
            type: 'pathLane',
            depth: level + 1,
            sheetItemKey: createStudioSheetItemKey.forSheetObjectSequenceClip(
              sheetObject,
              `${clip.trackId} ${lane}` as SequenceTrackId,
            ),
            sheetObject,
            clip,
            lane,
            pathObject: open.sourceObject,
            pathProp: open.pathProp,
            shouldRender,
            top: topSoFar,
            nodeHeight: shouldRender ? height : 0,
            heightIncludingChildren: shouldRender ? height : 0,
            n: nSoFar,
          })
          if (shouldRender) {
            nSoFar += 1
            topSoFar += height
          }
        }
      } else if (sourceObject) {
        addProps(
          sourceObject,
          val(
            sourceObject.template.getMapOfValidSequenceTracks_forStudio(
              getStudioActiveSequenceVariant(sourceObject.sheet.address),
            ),
          ),
          [],
          val(sourceObject.template.configPointer),
          row.children,
          level + 1,
          shouldRender,
        )
      }
      row.heightIncludingChildren = topSoFar - row.top
    }
  }

  function addGsapClipTrackRows(
    sheetObject: SheetObject,
    clips: Array<{trackId: SequenceTrackId; trackData: GsapClipTrack}>,
    arrayOfChildren: SequenceEditorTree_SheetObject['children'],
    level: number,
    shouldRender: boolean,
  ) {
    for (const {trackId, trackData} of clips) {
      const entry = getAnimationEntryForSheetObject(sheetObject)
      const displayLabel = entry?.label ?? trackData.gsapAnimationId
      const parts = readGsapHostParts({clip: trackData}, entry)
      const isCollapsed = isGsapHostCollapsed(
        createStudioSheetItemKey.forSheetObjectGsapClipTrack(
          sheetObject,
          trackId,
        ),
        parts,
      )

      const row: SequenceEditorTree_GsapClipTrack = {
        type: 'gsapClipTrack',
        isCollapsed,
        depth: level,
        sheetItemKey: createStudioSheetItemKey.forSheetObjectGsapClipTrack(
          sheetObject,
          trackId,
        ),
        sheetObject,
        trackId,
        trackData,
        displayLabel,
        hasParts: parts.length > 0,
        shouldRender,
        top: topSoFar,
        nodeHeight: shouldRender ? HEIGHT_OF_ANY_TITLE : 0,
        heightIncludingChildren: -1,
        children: [],
        n: nSoFar,
      }
      arrayOfChildren.push(row)

      if (shouldRender) {
        nSoFar += 1
        topSoFar += row.nodeHeight
      }

      addRowsInsideGsapClip(
        sheetObject,
        {trackId, trackData},
        parts,
        row.children,
        level + 1,
        shouldRender && !isCollapsed,
      )

      row.heightIncludingChildren = topSoFar - row.top
    }
  }

  function addProps(
    sheetObject: SheetObject,
    trackSetups: IPropPathToTrackIdTree,
    pathSoFar: PathToProp,
    parentPropConfig: PropTypeConfig_Compound<$IntentionalAny>,
    arrayOfChildren: PropRows,
    level: number,
    shouldRender: boolean,
  ) {
    for (const [propKey, setupOrSetups] of Object.entries(trackSetups)) {
      const propConfig = parentPropConfig.props[propKey]
      addProp(
        sheetObject,
        setupOrSetups!,
        [...pathSoFar, propKey],
        propConfig,
        arrayOfChildren,
        level,
        shouldRender,
      )
    }
  }

  function addProp(
    sheetObject: SheetObject,
    trackIdOrMapping: SequenceTrackId | IPropPathToTrackIdTree,
    pathToProp: PathToProp,
    conf: PropTypeConfig,
    arrayOfChildren: PropRows,
    level: number,
    shouldRender: boolean,
  ) {
    if (sheetObject.template.isNonSequencablePropPath(pathToProp)) {
      return
    }

    if (conf.type === 'compound') {
      const trackMapping =
        trackIdOrMapping as $IntentionalAny as IPropPathToTrackIdTree
      addProp_compound(
        sheetObject,
        trackMapping,
        conf,
        pathToProp,
        conf,
        arrayOfChildren,
        level,
        shouldRender,
      )
    } else if (conf.type === 'enum') {
      logger.warn('Prop type enum is not yet supported in the sequence editor')
    } else {
      const trackId = trackIdOrMapping as $IntentionalAny as SequenceTrackId

      addProp_primitive(
        sheetObject,
        trackId,
        pathToProp,
        conf,
        arrayOfChildren,
        level,
        shouldRender,
      )
    }
  }

  function addProp_compound(
    sheetObject: SheetObject,
    trackMapping: IPropPathToTrackIdTree,
    propConf: PropTypeConfig_Compound<UnknownValidCompoundProps>,
    pathToProp: PathToProp,
    conf: PropTypeConfig_Compound<$FixMe>,
    arrayOfChildren: PropRows,
    level: number,
    shouldRender: boolean,
  ) {
    // Not always this sheet's: an unfolded clip shows another object's props
    const {projectId, sheetId} = sheetObject.address
    const isCollapsedP =
      studio.atomP.ahistoric.projects.stateByProjectId[projectId]
        .stateBySheetId[sheetId].sequence.collapsableItems.byId[
        createStudioSheetItemKey.forSheetObjectProp(sheetObject, pathToProp)
      ].isCollapsed
    const isCollapsed = pointerToPrism(isCollapsedP).getValue() ?? false

    const row: SequenceEditorTree_PropWithChildren = {
      type: 'propWithChildren',
      isCollapsed,
      propConf,
      pathToProp,
      sheetItemKey: createStudioSheetItemKey.forSheetObjectProp(
        sheetObject,
        pathToProp,
      ),
      sheetObject: sheetObject,
      shouldRender,
      top: topSoFar,
      children: [],
      nodeHeight: shouldRender ? HEIGHT_OF_ANY_TITLE : 0,
      heightIncludingChildren: -1,
      depth: level,
      trackMapping,
      n: nSoFar,
    }
    arrayOfChildren.push(row)

    if (shouldRender) {
      topSoFar += row.nodeHeight
      nSoFar += 1
    }

    addProps(
      sheetObject,
      trackMapping,
      pathToProp,
      conf,
      row.children,
      level + 1,
      // collapsed shouldn't render child props
      shouldRender && !isCollapsed,
    )
    // }
    row.heightIncludingChildren = topSoFar - row.top
  }

  function addProp_primitive(
    sheetObject: SheetObject,
    trackId: SequenceTrackId,
    pathToProp: PathToProp,
    propConf: PropTypeConfig_AllSimples,
    arrayOfChildren: PropRows,
    level: number,
    shouldRender: boolean,
  ) {
    const row: SequenceEditorTree_PrimitiveProp = {
      type: 'primitiveProp',
      propConf: propConf,
      depth: level,
      sheetItemKey: createStudioSheetItemKey.forSheetObjectProp(
        sheetObject,
        pathToProp,
      ),
      sheetObject: sheetObject,
      pathToProp,
      shouldRender,
      top: topSoFar,
      nodeHeight: shouldRender ? HEIGHT_OF_ANY_TITLE : 0,
      heightIncludingChildren: shouldRender ? HEIGHT_OF_ANY_TITLE : 0,
      trackId,
      n: nSoFar,
    }
    arrayOfChildren.push(row)
    nSoFar += 1
    topSoFar += row.nodeHeight
  }

  return tree
}

/** View-model for rendering a GSAP parent clip bar on a sheet object row. */
export function sequenceEditorTreeGsapClipTrackLeafFromSheetObject(
  sheetRow: SequenceEditorTree_SheetObject,
): SequenceEditorTree_GsapClipTrack | null {
  const gsapClip = sheetRow.gsapClip
  if (!gsapClip) return null

  const children = sheetRow.children.filter(
    (
      child,
    ): child is
      SequenceEditorTree_GsapChildClip | SequenceEditorTree_GsapPart =>
      child.type === 'gsapChildClip' || child.type === 'gsapPart',
  )

  return {
    type: 'gsapClipTrack',
    isCollapsed: gsapClip.isCollapsed,
    depth: sheetRow.depth,
    sheetItemKey: createStudioSheetItemKey.forSheetObjectGsapClipTrack(
      sheetRow.sheetObject,
      gsapClip.trackId,
    ),
    sheetObject: sheetRow.sheetObject,
    trackId: gsapClip.trackId,
    trackData: gsapClip.trackData,
    displayLabel: gsapClip.displayLabel,
    hasParts: gsapClip.hasParts,
    shouldRender: sheetRow.shouldRender,
    top: sheetRow.top,
    nodeHeight: sheetRow.nodeHeight,
    heightIncludingChildren: sheetRow.heightIncludingChildren,
    children,
    n: sheetRow.n,
  }
}

/** View-model for rendering a ScrollTrigger bar on a sheet object row. */
export function sequenceEditorTreeGsapScrollTriggerTrackLeafFromSheetObject(
  sheetRow: SequenceEditorTree_SheetObject,
): SequenceEditorTree_GsapScrollTriggerTrack | null {
  const inline = sheetRow.gsapScrollTrigger
  if (!inline) return null

  const timelineChildren = sheetRow.children.filter(
    (child): child is SequenceEditorTree_GsapScrollTriggerChild =>
      child.type === 'gsapScrollTriggerChild',
  )

  return {
    type: 'gsapScrollTriggerTrack',
    isCollapsed: inline.isCollapsed,
    depth: sheetRow.depth,
    sheetItemKey: createStudioSheetItemKey.forSheetObjectGsapScrollTriggerTrack(
      sheetRow.sheetObject,
      inline.scrollTriggerId,
    ),
    sheetObject: sheetRow.sheetObject,
    scrollTriggerId: inline.scrollTriggerId,
    layout: inline.layout,
    kind: inline.kind,
    animationSpanSeconds: inline.animationSpanSeconds,
    displayLabel: inline.displayLabel,
    shouldRender: sheetRow.shouldRender,
    top: sheetRow.top,
    nodeHeight: sheetRow.nodeHeight,
    heightIncludingChildren: sheetRow.heightIncludingChildren,
    children: timelineChildren,
    n: sheetRow.n,
  }
}
