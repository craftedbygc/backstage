/**
 * What an unfolded path clip shows on the timeline: when it is at each point,
 * and what it looks at. Everything is on the clip's own time, so it is scrubbed
 * along with the rest of the sequence.
 */
import type {Pointer} from '@unseenco/backstage/dataverse'
import {Atom, val} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {
  aheadDistance,
  turnBackTime,
} from '@unseenco/backstage-shared/paths/createPathLook'
import {getPathSampler} from '@unseenco/backstage-shared/paths/createPathSampler'
import {
  canRetimePoint,
  clearTimes,
  holdPoint,
  listLookKeys,
  moveLookKey,
  moveLookSpan,
  removeLookKey,
  removePoint,
  retimePoint,
  updateLookKey,
} from '@unseenco/backstage-shared/paths/editPath'
import type {
  PathLookKey,
  PathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
import {sequenceClipRange} from '@unseenco/backstage-shared/sequence/sequenceClips'
import {
  ClipTimeContext,
  clipTimeAttrs,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/clipTime'
import RightRow from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/Row'
import {
  collectSequenceEditorSnapPositions,
  snapPositionsStateD,
  snapToNone,
  snapToSome,
} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/KeyframeSnapTarget'
import {shouldDeferToDopeSheetMarqueeSelection} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/shouldDeferToDopeSheetMarqueeSelection'
import EasingEditor from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/CurveEditorPopover/EasingEditor'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {SequenceEditorTree_PathLane} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/tree'
import DopeSnap from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnap'
import {DopeSnapHitZone} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/RightOverlay/DopeSnapHitZoneUI'
import {Tooltip} from '@unseenco/backstage/studio/primitives'
import {getClipTimeMap} from '@unseenco/backstage/studio/sequenceClips/openClip'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import getStudio from '@unseenco/backstage/studio/getStudio'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import {useCssCursorLock} from '@unseenco/backstage/studio/uiComponents/PointerEventsHandler'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import useContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import type {IContextMenuItem} from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import type {DragOpts} from '@unseenco/backstage/studio/uiComponents/useDrag'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {valTracksByObjectForSheetVariant} from '@unseenco/backstage/studio/utils/sequenceVariantHelpers'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {uniq} from 'lodash-es'
import React, {useLayoutEffect, useMemo, useRef} from 'react'
import {editPath, readPath, setPathTemporarily} from './editPathProp'
import type {PathPropRef} from './editPathProp'
import {useLookKeyPopover} from './LookKeyPopover'
import {findFastTurns, speedGraph} from './pathGraph'
import {
  getSelectedPart,
  nameOfTarget,
  PART_NAMES,
  partAtTime,
  positionsOnSheetOf,
  selectPart,
} from './pathLane'
import {addPartAt} from './pathEdits'
import {usePartAtPlayhead} from './usePartAtPlayhead'
import styles from './PathLanes.module.css'

type Lane = {
  leaf: SequenceEditorTree_PathLane
  pathRef: PathPropRef
  path: PathValue
  /** The width of the whole path, in Studio px. */
  width: number
  /** `s` or `%`. */
  unit: string
  /** From a time of the path to one of the sequence. */
  toSequence: (time: number) => number
}

/** How long a point waits when it is asked to. */
const NEW_HOLD = 0.08
/** Below this a span has no room for the name of what it looks at. */
const MIN_NAMED_SPAN_PX = 40
/** Close to what a look key does without an easing of its own. */
const CALM: [number, number, number, number] = [0.65, 0, 0.35, 1]

const PathLaneRow: React.FC<{
  leaf: SequenceEditorTree_PathLane
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) => (
  <RightRow
    layoutP={layoutP}
    leaf={leaf}
    isCollapsed={false}
    node={<PathLane leaf={leaf} layoutP={layoutP} />}
  />
)

export default PathLaneRow

const PathLane: React.FC<{
  leaf: SequenceEditorTree_PathLane
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({leaf, layoutP}) => {
  const {sheetObject, clip, pathObject, pathProp} = leaf
  const pathRef = useMemo(
    () => ({obj: pathObject, pathProp}),
    [pathObject, pathProp],
  )
  const path = usePrism(() => readPath(pathRef), [pathRef])
  const {offset, speed, from, to, left, width, unit} = usePrism(() => {
    const map = getClipTimeMap(sheetObject, clip)
    const range = sequenceClipRange(clip.clip, [])
    const fromUnitSpace = val(layoutP.scaledSpace.fromUnitSpace)
    return {
      ...map,
      ...range,
      left: val(layoutP.scaledSpace.leftPadding) + fromUnitSpace(map.offset),
      width: fromUnitSpace(1 / map.speed),
      unit: isSheetInPageMode(sheetObject.sheet) ? '%' : 's',
    }
  }, [sheetObject, clip, layoutP])
  const clipTime = useMemo(() => ({offset, speed}), [offset, speed])

  const type = leaf.lane === 'points' ? 'point' : 'look'
  const atPlayhead = usePartAtPlayhead(leaf)
  const [laneRef, laneNode] = useRefAndState<HTMLDivElement | null>(null)
  const timeAt = (clientX: number, box: DOMRect) =>
    (clientX - box.left) / box.width
  const menuTime = useRef(0)
  const [menu] = useContextMenu(laneNode, {
    displayName: leaf.lane === 'points' ? 'Points' : 'Look',
    menuItems: () => [
      {
        type: 'normal',
        label: atPlayhead.label,
        enabled: !atPlayhead.problem,
        callback: atPlayhead.toggle,
      },
      {
        type: 'normal',
        label: `Add ${PART_NAMES[type]} here`,
        enabled: !!path && !partAtTime(path, type, menuTime.current, 0),
        callback: () => addPartAt(pathRef, type, menuTime.current),
      },
    ],
  })
  if (!path) return null

  const lane: Lane = {
    leaf,
    pathRef,
    path,
    width,
    unit,
    toSequence: (time) => offset + time / speed,
  }
  return (
    <ClipTimeContext.Provider value={clipTime}>
      {menu}
      <div
        ref={laneRef}
        className={styles.lane}
        style={{left, width}}
        data-testid={`path-lane-${leaf.lane}`}
        {...clipTimeAttrs(clipTime)}
        onDoubleClick={(e) => {
          const time = timeAt(
            e.clientX,
            e.currentTarget.getBoundingClientRect(),
          )
          if (e.target !== e.currentTarget || time < 0 || time > 1) return
          addPartAt(pathRef, type, time)
        }}
        // Capture: the menu stops the event at the lane
        onContextMenuCapture={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          menuTime.current = Math.min(1, Math.max(0, timeAt(e.clientX, box)))
        }}
      >
        <div
          className={styles.playedRange}
          style={{left: from * width, width: (to - from) * width}}
        />
        {leaf.lane === 'points' ? (
          <PointsLane {...lane} />
        ) : (
          <LookLane {...lane} duration={1 / speed} />
        )}
        <SnapTargets lane={lane} from={from} to={to} />
      </div>
    </ClipTimeContext.Provider>
  )
}

/** While a look key is dragged, the dots of the points are what it snaps to. */
const isMovingLookKey = new Atom(false)

/**
 * What is snapped to of what the clip plays: all of it by the playhead, and the
 * points by a look key.
 */
const SnapTargets: React.FC<{lane: Lane; from: number; to: number}> = ({
  lane: {leaf, path, width},
  from,
  to,
}) => {
  const isPlayhead = useVal(snapPositionsStateD).mode === 'snapToAll'
  const isLookKey = useVal(isMovingLookKey.pointer) && leaf.lane === 'points'
  if (!isPlayhead && !isLookKey) return null
  const times =
    leaf.lane === 'points'
      ? getPathSampler(path).timing.stops.flatMap((s) => [s.arrive, s.leave])
      : listLookKeys(path).map(({time}) => time)
  return uniq(times)
    .filter((time) => isLookKey || (time >= from && time <= to))
    .map((time) => (
      <div
        key={time}
        className={styles.snapTarget}
        style={{left: time * width}}
      >
        <DopeSnapHitZone isDragging={false} position={time} />
      </div>
    ))
}

/**
 * Dragging something in a lane along its time. `edit` gets the path as it was
 * when the drag started.
 */
function useLaneDrag(
  node: HTMLElement | null,
  lane: Lane,
  drag: {
    disabled?: boolean
    /** Whether it goes to what is under the pointer. */
    snaps?: boolean
    timeAtStart: number
    onStart?: () => void
    edit: (path: PathValue, time: number, event: MouseEvent) => PathValue
  },
): boolean {
  const latest = useRef({lane, drag})
  latest.current = {lane, drag}
  const {disabled, snaps = true} = drag
  const opts = useMemo(
    (): DragOpts => ({
      debugName: 'pathLane',
      disabled,
      onDragStart(event) {
        if (shouldDeferToDopeSheetMarqueeSelection(event)) return false
        const {lane, drag} = latest.current
        drag.onStart?.()
        if (snaps) beginSnapping(lane)
        let temp: CommitOrDiscard | undefined
        return {
          onDrag(dx, _dy, e) {
            const snapped = snaps
              ? DopeSnap.checkIfMouseEventSnapToPos(e, {ignore: node})
              : undefined
            const time = snapped ?? drag.timeAtStart + dx / lane.width
            temp?.discard()
            temp = setPathTemporarily(
              lane.pathRef,
              drag.edit(lane.path, time, e),
            )
          },
          onDragEnd(happened) {
            if (happened) temp?.commit()
            else temp?.discard()
            snapToNone()
          },
        }
      },
    }),
    [node, disabled, snaps],
  )
  const [isDragging] = useDrag(node, opts)
  useCssCursorLock(
    isDragging,
    // Only this one lets the pointer reach what can be snapped to
    snaps ? 'draggingPositionInSequenceEditor' : 'dragging',
    'ew-resize',
  )
  return isDragging
}

function beginSnapping({leaf: {sheetObject, clip}}: Lane) {
  const {address} = sheetObject
  snapToSome(
    collectSequenceEditorSnapPositions(
      valTracksByObjectForSheetVariant(
        getStudio().atomP.historic.coreByProject[address.projectId].sheetsById[
          address.sheetId
        ],
        clip.trackVariant,
      ) ?? {},
      {
        sheetAddress: address,
        shouldIncludeKeyframe: () => true,
        shouldIncludeClip: () => true,
      },
    ),
  )
}

const format = ({toSequence, unit}: Lane, time: number) =>
  `${toSequence(time).toFixed(2)}${unit}`

// --- Points ------------------------------------------------------------------

const PointsLane: React.FC<Lane> = (lane) => {
  const {path, pathRef} = lane
  const graph = useMemo(() => speedGraph(path), [path])
  const selected = usePrism(() => getSelectedPart(pathRef), [pathRef])
  const {stops} = getPathSampler(path).timing
  return (
    <>
      <svg
        className={styles.speed}
        data-even={path.timing === 'even' ? '' : undefined}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <polygon points={graph} />
      </svg>
      {stops.map(({arrive, leave}, i) => {
        // A closed path arrives at its first point again
        const point = path.points[i % path.points.length]
        return (
          <PointDot
            key={i}
            lane={lane}
            id={point.id}
            index={i}
            arrive={arrive}
            leave={leave}
            isReturn={i === path.points.length}
            isSelected={selected?.type === 'point' && selected.id === point.id}
          />
        )
      })}
    </>
  )
}

const PointDot: React.FC<{
  lane: Lane
  id: string
  index: number
  arrive: number
  leave: number
  isReturn: boolean
  isSelected: boolean
}> = ({lane, id, index, arrive, leave, isReturn, isSelected}) => {
  const {path, pathRef, width} = lane
  const [dotRef, dot] = useRefAndState<HTMLDivElement | null>(null)
  const [holdRef, hold] = useRefAndState<HTMLDivElement | null>(null)
  const isEven = path.timing === 'even'
  const canMove = !isReturn && canRetimePoint(path, id)
  const {at} = path.points.find((p) => p.id === id)!
  const waits = leave - arrive

  useLaneDrag(dot, lane, {
    timeAtStart: arrive,
    disabled: isReturn,
    onStart: () => selectPart(pathRef, 'point', id),
    edit: (atStart, time, {altKey}) =>
      altKey && !isEven
        ? // From here on, the point waits until the pointer
          holdPoint(atStart, id, Math.max(0, time - arrive))
        : retimePoint(atStart, id, time),
  })
  useLaneDrag(hold, lane, {
    timeAtStart: leave,
    onStart: () => selectPart(pathRef, 'point', id),
    edit: (atStart, time) => holdPoint(atStart, id, Math.max(0, time - arrive)),
  })

  const item = (
    label: string,
    edit: (p: PathValue) => PathValue,
    enabled = true,
  ): IContextMenuItem => ({
    type: 'normal',
    label,
    enabled,
    callback: () => editPath(pathRef, edit),
  })
  const [menu] = useContextMenu(dot, {
    displayName: `Point ${index + 1}`,
    menuItems: [
      waits > 0
        ? item('Don’t wait here', (p) => holdPoint(p, id, 0))
        : item('Wait here', (p) => holdPoint(p, id, NEW_HOLD), !isEven),
      item(
        'Time it by distance',
        (p) => clearTimes(p, id),
        !isEven && at !== undefined,
      ),
      item(
        'Time all points by distance',
        (p) => clearTimes(p),
        !isEven && path.points.some((p) => p.at !== undefined),
      ),
      item('Delete point', (p) => removePoint(p, id), path.points.length > 2),
    ],
  })

  return (
    <>
      {menu}
      {waits > 0 && !isReturn && (
        <div
          className={styles.hold}
          style={{left: arrive * width, width: waits * width}}
        >
          <div ref={holdRef} className={styles.holdEnd} />
        </div>
      )}
      <Tooltip
        content={
          isReturn
            ? `Back at point 1, at ${format(lane, arrive)}`
            : `Point ${index + 1}, at ${format(lane, arrive)}${
                waits > 0 ? `. Waits until ${format(lane, leave)}` : ''
              }${
                isEven
                  ? '. The speed is even: turn that off to time the points.'
                  : canMove
                    ? '. Drag to get there sooner or later, with Alt to wait.'
                    : ''
              }`
        }
      >
        <div
          ref={dotRef}
          className={styles.dot}
          style={{left: arrive * width}}
          data-testid="path-point"
          data-auto={canMove && at === undefined ? '' : undefined}
          data-movable={canMove ? '' : undefined}
          data-even={isEven || isReturn ? '' : undefined}
          data-sel={isSelected && !isReturn ? '' : undefined}
          onClick={() => selectPart(pathRef, 'point', id)}
        >
          <i />
        </div>
      </Tooltip>
    </>
  )
}

// --- Look --------------------------------------------------------------------

const LookLane: React.FC<Lane & {duration: number}> = (props) => {
  const {duration, ...lane} = props
  const {path, pathRef, width, unit} = lane
  const keys = useMemo(() => listLookKeys(path), [path])
  const selected = usePrism(() => getSelectedPart(pathRef), [pathRef])
  // On a page there is no telling how fast someone scrolls
  const fastTurns = usePrism(
    () =>
      unit === 's'
        ? findFastTurns(path, positionsOnSheetOf(pathRef), duration)
        : [],
    [path, pathRef, duration, unit],
  )
  const {curve, timing} = getPathSampler(path)
  const turnsBackAt = turnBackTime(path, curve, timing)
  return (
    <>
      {keys.length === 0 && (
        <span className={styles.hint}>
          Looks ahead. Double-click to look at something.
        </span>
      )}
      {keys.map(({key, time}, i) => (
        <LookSpan
          key={`span ${key.id}`}
          lane={lane}
          lookKey={key}
          from={time}
          to={keys[i + 1]?.time ?? turnsBackAt ?? 1}
          next={keys[i + 1]?.key}
        />
      ))}
      {turnsBackAt !== undefined && (
        <LookSpan
          lane={lane}
          lookKey={keys[keys.length - 1].key}
          from={turnsBackAt}
          to={1}
          next={keys[0].key}
          label={`Back to ${nameOfTarget(keys[0].key.to)}`}
          isFixed
        />
      )}
      {keys.map(({key, time}) => (
        <LookKeyDiamond
          key={key.id}
          lane={lane}
          lookKey={key}
          time={time}
          isSelected={selected?.type === 'look' && selected.id === key.id}
        />
      ))}
      {fastTurns.map(({from, to, speed}) => (
        <Tooltip
          key={from}
          content={`Turns up to ${Math.round(speed)}° a second here, which can feel abrupt.`}
        >
          <div
            className={styles.fastTurn}
            style={{
              left: from * width,
              width: Math.max(3, (to - from) * width),
            }}
          />
        </Tooltip>
      ))}
    </>
  )
}

const LookSpan: React.FC<{
  lane: Lane
  lookKey: PathLookKey
  from: number
  to: number
  /** What it turns to on the way. */
  next: PathLookKey | undefined
  /** Instead of what it looks at. */
  label?: string
  /** Whether its time follows from the path, so it can't be moved. */
  isFixed?: boolean
}> = ({lane, lookKey, from, to, next, label, isFixed}) => {
  const {width, pathRef, path, toSequence, unit} = lane
  const [ref, node] = useRefAndState<HTMLButtonElement | null>(null)
  useLaneDrag(node, lane, {
    disabled: !next || isFixed,
    // Its keys are away from the pointer, as with the bar between keyframes
    snaps: false,
    timeAtStart: from,
    edit: (atStart, time) => moveLookSpan(atStart, lookKey.id, time - from),
  })
  const popover = usePopover({debugName: 'pathLookEasing'}, () => (
    <BasicPopover>
      <EasingEditor
        title="Turn easing"
        range={[toSequence(from), toSequence(to)]}
        unit={unit}
        easing={lookKey.ease ?? CALM}
        applyEasing={(ease) =>
          setPathTemporarily(
            pathRef,
            updateLookKey(readPath(pathRef) ?? path, lookKey.id, {ease}),
          )
        }
        onRequestClose={popover.close}
      />
    </BasicPopover>
  ))
  const name = nameOfTarget(lookKey.to)
  const isStill =
    !!next && JSON.stringify(next.to) === JSON.stringify(lookKey.to)
  const spanWidth = (to - from) * width
  return (
    <>
      {popover.node}
      <button
        ref={ref}
        type="button"
        className={styles.span}
        style={{left: from * width, width: spanWidth}}
        data-last={next ? undefined : ''}
        data-fixed={isFixed ? '' : undefined}
        data-still={isStill ? '' : undefined}
        data-open={popover.isOpen ? '' : undefined}
        aria-label={
          next ? `Easing from ${name} to ${nameOfTarget(next.to)}` : name
        }
        onClick={(e) => next && popover.toggle(e, e.currentTarget)}
      >
        {spanWidth > MIN_NAMED_SPAN_PX && <span>{label ?? name}</span>}
      </button>
    </>
  )
}

const LookKeyDiamond: React.FC<{
  lane: Lane
  lookKey: PathLookKey
  time: number
  isSelected: boolean
}> = ({lane, lookKey, time, isSelected}) => {
  const {path, pathRef, width} = lane
  const {id} = lookKey
  const [ref, node] = useRefAndState<HTMLDivElement | null>(null)
  const popover = useLookKeyPopover(pathRef, id)
  const isDragging = useLaneDrag(node, lane, {
    timeAtStart: time,
    onStart: () => selectPart(pathRef, 'look', id),
    edit: (atStart, next) =>
      moveLookKey(atStart, id, Math.min(1, Math.max(0, next))),
  })
  useLayoutEffect(() => {
    if (!isDragging) return
    isMovingLookKey.set(true)
    return () => isMovingLookKey.set(false)
  }, [isDragging])
  const [menu] = useContextMenu(node, {
    displayName: `Look: ${nameOfTarget(lookKey.to)}`,
    menuItems: [
      {
        type: 'normal',
        label: 'Delete look key',
        callback: () => editPath(pathRef, (p) => removeLookKey(p, id)),
      },
    ],
  })
  return (
    <>
      {menu}
      {popover.node}
      <Tooltip
        content={describeLookKey(lookKey, path) + `, at ${format(lane, time)}`}
      >
        <div
          ref={ref}
          className={styles.key}
          style={{left: time * width}}
          data-testid="path-look-key"
          data-sel={isSelected ? '' : undefined}
          onClick={(e) => {
            selectPart(pathRef, 'look', id)
            popover.toggle(e, e.currentTarget)
          }}
        >
          <i />
        </div>
      </Tooltip>
    </>
  )
}

function describeLookKey({to}: PathLookKey, path: PathValue): string {
  switch (to.type) {
    case 'ahead':
      return `Looks ${aheadDistance(to, getPathSampler(path).curve).toFixed(1)} ahead on the path`
    case 'point':
      return `Looks at ${to.pos.map((v) => v.toFixed(1)).join(', ')}`
    case 'object':
      return `Looks at ${to.key}`
    case 'angle':
      return 'Looks in a fixed direction'
  }
}
