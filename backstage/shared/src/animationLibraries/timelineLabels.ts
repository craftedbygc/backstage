import {crossBundleSingleton} from '@unseenco/backstage-shared/utils/crossBundleSingleton'
import type {AnimationLibraryChild, AnimationLibraryLabel} from './types'

/** Labels and children closer than this are at the same time. */
const SAME_TIME_SECONDS = 1e-4
/** Differences below this are rounding, not a move. */
const ROUNDING_SECONDS = 1e-6
/** `set()` calls get a bar this long, see `readGsapTimelineChildren`. */
const SET_SECONDS = 0.01

type Anchor = {
  child: unknown
  edge: 'start' | 'end'
  /** How far after the edge the label is: minus the delay, or only rounding. */
  offset: number
}

type LabelState = {
  /** Undefined for a label that touches no child: it stays where it is. */
  anchor: Anchor | undefined
  /** Where the label was put last, to notice when the author's code moves it. */
  time: number
}

/**
 * Per timeline instance, and shared by every bundle: core and Studio both write child
 * timings, and only the first write still sees the timings from the author's code.
 */
function getLabelStates(): WeakMap<object, Map<string, LabelState>> {
  return crossBundleSingleton(
    'animationLibrary_labelStates',
    () => new WeakMap(),
  )
}

/** The names of the labels tied to each child instance. */
function getLabelsByChild(): WeakMap<object, Set<string>> {
  return crossBundleSingleton(
    'animationLibrary_labelsByChild',
    () => new WeakMap(),
  )
}

const NO_LABELS: ReadonlySet<string> = new Set()

/**
 * The labels that move along when a timeline's child is retimed. Known once
 * `writeChildTimings()` has run for the timeline.
 */
export function labelsHeldByChild(child: unknown): ReadonlySet<string> {
  return getLabelsByChild().get(child as object) ?? NO_LABELS
}

const edgeTime = (child: AnimationLibraryChild, edge: Anchor['edge']) =>
  edge === 'start' ? child.localStart : child.localStart + child.localDuration

type ReadInsertion = (child: AnimationLibraryChild) => number

function findAnchor(
  time: number,
  children: ReadonlyArray<AnimationLibraryChild>,
  readInsertion: ReadInsertion,
): Anchor | undefined {
  const places: Array<[Anchor['edge'], ReadInsertion]> = [
    ['start', (c) => edgeTime(c, 'start')],
    // A label that a delayed child was added at. It goes with the child's start.
    ['start', readInsertion],
    ['end', (c) => edgeTime(c, 'end')],
  ]
  for (const [edge, timeOf] of places) {
    const touching = children.filter(
      (c) => Math.abs(timeOf(c) - time) < SAME_TIME_SECONDS,
    )
    const child =
      touching.find((c) => c.localDuration > SET_SECONDS) ?? touching[0]
    if (child) {
      return {
        child: child.animation,
        edge,
        offset: time - edgeTime(child, edge),
      }
    }
  }
  return undefined
}

/**
 * Keeps a timeline's labels next to the children they were written beside. Call it
 * before the children are retimed, and call what it returns afterwards.
 *
 * A label is tied to a child once, the first time it is seen (so with the timings
 * from the author's code), and stays tied to it whatever it later coincides with.
 */
export function holdLabelsToChildren(p: {
  timeline: object
  readLabels: () => AnimationLibraryLabel[]
  readChildren: () => AnimationLibraryChild[]
  /** Where a child was added, in seconds: its start without its own delay. */
  readInsertion: ReadInsertion
  writeLabel: (name: string, seconds: number) => void
}): () => void {
  const labels = p.readLabels()
  if (labels.length === 0) return () => {}

  const allStates = getLabelStates()
  const previous = allStates.get(p.timeline)
  const states = new Map<string, LabelState>()
  let children: AnimationLibraryChild[] | undefined
  for (const {name, time} of labels) {
    const known = previous?.get(name)
    states.set(
      name,
      known && Math.abs(known.time - time) < ROUNDING_SECONDS
        ? known
        : {
            time,
            anchor: findAnchor(
              time,
              (children ??= p.readChildren()),
              p.readInsertion,
            ),
          },
    )
  }
  allStates.set(p.timeline, states)
  const labelsByChild = getLabelsByChild()
  for (const [name, {anchor}] of states) {
    const before = previous?.get(name)?.anchor
    if (before && before.child !== anchor?.child) {
      labelsByChild.get(before.child as object)?.delete(name)
    }
    if (!anchor) continue
    const child = anchor.child as object
    const held = labelsByChild.get(child)
    if (held) held.add(name)
    else labelsByChild.set(child, new Set([name]))
  }

  return () => {
    const byInstance = new Map(p.readChildren().map((c) => [c.animation, c]))
    for (const [name, state] of states) {
      const child = state.anchor && byInstance.get(state.anchor.child)
      if (!child) continue
      // A child moved closer to 0 than its delay leaves no room for the label.
      const time = Math.max(
        edgeTime(child, state.anchor!.edge) + state.anchor!.offset,
        0,
      )
      if (Math.abs(time - state.time) < ROUNDING_SECONDS) continue
      p.writeLabel(name, time)
      state.time = time
    }
  }
}
