/** Changes to a path, as Studio makes them. Each returns a new value. */
import {bezierPoint} from './createPathCurve'
import type {PlaceOnCurve} from './createPathCurve'
import {timeOfLookKey} from './createPathLook'
import {getPathSampler} from './createPathSampler'
import {MIN_GAP} from './createPathTiming'
import type {
  PathLookKey,
  PathLookTarget,
  PathPoint,
  PathValue,
  Vec3,
} from './pathValue'
import {
  add,
  clamp,
  distanceBetween,
  dot,
  lengthOf,
  scaled,
  subtract,
} from './vec3'

/** Finer than anyone can see, and short to save. */
const rounded = (v: number) => Math.round(v * 1e4) / 1e4
const roundedVec = (v: Vec3): Vec3 => [
  rounded(v[0]),
  rounded(v[1]),
  rounded(v[2]),
]

function newId(path: PathValue): string {
  const taken = [...path.points, ...path.look].map((x) => x.id)
  for (;;) {
    const id = Math.random().toString(36).slice(2, 8)
    if (id !== '' && !taken.includes(id)) return id
  }
}

const updatePoint = (
  path: PathValue,
  id: string,
  update: (point: PathPoint) => PathPoint,
): PathValue => ({
  ...path,
  points: path.points.map((p) => (p.id === id ? update(p) : p)),
})

const without = <T extends object, K extends keyof T>(
  value: T,
  ...keys: K[]
): Omit<T, K> => {
  const result = {...value}
  for (const key of keys) delete result[key]
  return result
}

const indexOfPoint = (path: PathValue, id: string) =>
  path.points.findIndex((p) => p.id === id)

// --- The line ----------------------------------------------------------------

export const movePoint = (path: PathValue, id: string, pos: Vec3): PathValue =>
  updatePoint(path, id, (p) => ({...p, pos: roundedVec(pos)}))

/** A point's handles as they are now, set or automatic. `undefined` at an open end. */
export function handlesOf(
  path: PathValue,
  id: string,
): {in: Vec3 | undefined; out: Vec3 | undefined} {
  const {segments, isClosed} = getPathSampler(path).curve
  const i = indexOfPoint(path, id)
  const before = segments[isClosed && i === 0 ? segments.length - 1 : i - 1]
  const after = segments[i]
  return {
    in: before && subtract(before[2], before[3]),
    out: after && subtract(after[1], after[0]),
  }
}

/**
 * Sets one of a point's handles, relative to the point. The other one stays in
 * line with it at its own length, unless `alone`.
 */
export function moveHandle(
  path: PathValue,
  id: string,
  side: 'in' | 'out',
  handle: Vec3,
  alone = false,
): PathValue {
  const now = handlesOf(path, id)
  const other = side === 'in' ? 'out' : 'in'
  const size = lengthOf(handle)
  const otherNow = now[other]
  const opposite =
    alone && otherNow
      ? otherNow
      : size > 0
        ? scaled(handle, -(otherNow ? lengthOf(otherNow) : size) / size)
        : (otherNow ?? [0, 0, 0])
  return updatePoint(path, id, (p) => ({
    ...p,
    [side]: roundedVec(handle),
    [other]: roundedVec(opposite),
  }))
}

/** Lets the curve through a point follow from its neighbours again. */
export const smoothPoint = (path: PathValue, id: string): PathValue =>
  updatePoint(path, id, (p) => without(p, 'in', 'out'))

/**
 * Bends the line so that it goes through `to` at a place, by moving the points
 * on either side of it: the nearer one the most.
 */
export function bendPath(
  path: PathValue,
  {segment, k}: PlaceOnCurve,
  to: Vec3,
): PathValue {
  const a = path.points[segment]
  const b = path.points[(segment + 1) % path.points.length]
  const q = 1 - k
  const weightA = q * q * q + 3 * q * q * k
  const weightB = 1 - weightA
  const total = weightA * weightA + weightB * weightB
  let posA = a.pos
  let posB = b.pos
  let result = path
  // The curve depends on all the points, so it takes a few tries to get there
  for (let i = 0; i < 10; i++) {
    const {segments} = getPathSampler(result).curve
    const off = subtract(to, bezierPoint(segments[segment], k))
    if (lengthOf(off) < 1e-5) break
    posA = add(posA, off, weightA / total)
    posB = add(posB, off, weightB / total)
    result = {
      ...path,
      points: path.points.map((p) =>
        p === a ? {...p, pos: posA} : p === b ? {...p, pos: posB} : p,
      ),
    }
  }
  return movePoint(movePoint(result, a.id, posA), b.id, posB)
}

/** Puts look keys back at the times they had, after points were added or removed. */
function withLookTimesOf(before: PathValue, after: PathValue): PathValue {
  const {timing} = getPathSampler(before)
  return {
    ...after,
    look: after.look.flatMap((key) => {
      const time = timeOfLookKey(key, before.points, timing)
      return time === undefined ? [] : [{...key, ...anchorAt(after, time)}]
    }),
  }
}

/** Adds a point on the line, which keeps its shape. */
export function addPointAt(
  path: PathValue,
  distance: number,
): {path: PathValue; id: string} {
  const {curve} = getPathSampler(path)
  const {segment, k} = curve.place(distance)
  const id = newId(path)
  const points = path.points.map((p) => ({...p}))
  const a = points[segment]
  const b = points[(segment + 1) % points.length]
  // Handles belong to a segment that is now shorter
  if (a.in && a.out) a.out = roundedVec(scaled(a.out, k))
  if (b.in && b.out) b.in = roundedVec(scaled(b.in, 1 - k))
  points.splice(segment + 1, 0, {
    id,
    pos: roundedVec(bezierPoint(curve.segments[segment], k)),
  })
  return {path: withLookTimesOf(path, {...path, points}), id}
}

/**
 * Adds a point where the path is at a time, and keeps it at that time: by
 * distance alone it would end up a little next to it.
 */
export function addPointAtTime(
  path: PathValue,
  time: number,
): {path: PathValue; id: string} {
  const added = addPointAt(path, getPathSampler(path).timing.distanceAt(time))
  return path.timing === 'even'
    ? added
    : {
        ...added,
        path: updatePoint(added.path, added.id, (p) => ({
          ...p,
          at: rounded(time),
        })),
      }
}

/** Carries an open path on past one of its ends, the way it was going. */
export function extendPath(
  path: PathValue,
  end: 'start' | 'end',
): {path: PathValue; id: string} {
  const {curve} = getPathSampler(path)
  const {distances, length} = curve
  const count = distances.length - 1
  const lastSpan =
    end === 'start' ? distances[1] : distances[count] - distances[count - 1]
  const step = Math.max(Math.min(lastSpan, length / count) * 0.75, 1e-3)
  const id = newId(path)
  const added: PathPoint = {
    id,
    pos: roundedVec(curve.positionAt(end === 'start' ? -step : length + step)),
  }
  // What was the end has a time of its own now
  const points = path.points.map((p, i) =>
    i === (end === 'start' ? 0 : path.points.length - 1) ? without(p, 'at') : p,
  )
  return {
    path: {
      ...path,
      points: end === 'start' ? [added, ...points] : [...points, added],
    },
    id,
  }
}

/** Removes a point. A path always keeps two. */
export function removePoint(path: PathValue, id: string): PathValue {
  if (path.points.length <= 2) return path
  const points = path.points.filter((p) => p.id !== id)
  return withLookTimesOf(path, {
    ...path,
    closed: path.closed && points.length > 2,
    points,
  })
}

/** Evens the line out a little: every point moves towards the middle of its neighbours. */
export function relaxPath(path: PathValue): PathValue {
  const {points} = path
  const n = points.length
  const isClosed = path.closed && n > 2
  return {
    ...path,
    points: points.map((p, i) => {
      if (!isClosed && (i === 0 || i === n - 1)) return p
      const a = points[(i + n - 1) % n].pos
      const b = points[(i + 1) % n].pos
      // Not halfway, but as far between them as it is now
      const chord = subtract(b, a)
      const size = dot(chord, chord)
      const k =
        size > 0 ? clamp(dot(subtract(p.pos, a), chord) / size, 0.1, 0.9) : 0.5
      const middle = add(a, chord, k)
      return {
        ...without(p, 'in', 'out'),
        pos: roundedVec(add(p.pos, subtract(middle, p.pos), 0.35)),
      }
    }),
  }
}

// --- Its times ---------------------------------------------------------------

/** Saves the times that points have now, so that they stay when another one's changes. */
function pinTimes(path: PathValue, indices: number[]): PathValue {
  const {stops} = getPathSampler(path).timing
  return {
    ...path,
    points: path.points.map((p, i) =>
      // The first and last points have no time of their own
      indices.includes(i) && i > 0 && i < stops.length - 1 && p.at === undefined
        ? {...p, at: rounded(stops[i].arrive)}
        : p,
    ),
  }
}

/** The earliest and latest a point can be reached, with its wait. */
export function timeLimitsOf(
  path: PathValue,
  id: string,
): {min: number; max: number} {
  const {stops} = getPathSampler(path).timing
  const i = indexOfPoint(path, id)
  const hold = stops[i].leave - stops[i].arrive
  return {
    min: (stops[i - 1]?.leave ?? 0) + MIN_GAP,
    max: (stops[i + 1]?.arrive ?? 1) - hold - MIN_GAP,
  }
}

/** Whether a point's time can be changed: the first and last ones are at the ends. */
export function canRetimePoint(path: PathValue, id: string): boolean {
  const {stops} = getPathSampler(path).timing
  const i = indexOfPoint(path, id)
  return path.timing === 'points' && i > 0 && i < stops.length - 1
}

/** Arrives at a point at another time. All other points keep theirs. */
export function retimePoint(
  path: PathValue,
  id: string,
  at: number,
): PathValue {
  if (!canRetimePoint(path, id)) return path
  const i = indexOfPoint(path, id)
  const {min, max} = timeLimitsOf(path, id)
  return updatePoint(pinTimes(path, [i - 1, i + 1]), id, (p) => ({
    ...p,
    at: rounded(clamp(at, min, max)),
  }))
}

/** Works out a point's time from the distance again, or every point's. */
export const clearTimes = (path: PathValue, id?: string): PathValue => ({
  ...path,
  points: path.points.map((p) =>
    id === undefined || p.id === id ? without(p, 'at') : p,
  ),
})

/** Waits at a point. All points keep their times. */
export function holdPoint(
  path: PathValue,
  id: string,
  hold: number,
): PathValue {
  const i = indexOfPoint(path, id)
  const {stops} = getPathSampler(path).timing
  const isLast = i === stops.length - 1
  // The last point is reached that much earlier
  const longest = isLast
    ? 1 - stops[i - 1].leave
    : stops[i + 1].arrive - stops[i].arrive
  const length = rounded(clamp(hold, 0, Math.max(0, longest - MIN_GAP)))
  return updatePoint(pinTimes(path, [i - 1, i, i + 1]), id, (p) =>
    length > 0 ? {...p, hold: length} : without(p, 'hold'),
  )
}

// --- Its look ----------------------------------------------------------------

/** How to save a time for a look key, so that it moves along with the points. */
export function anchorAt(
  path: PathValue,
  time: number,
): Pick<PathLookKey, 'after' | 'k'> {
  const {stops} = getPathSampler(path).timing
  const t = clamp(time, 0, 1)
  let i = 0
  while (i < path.points.length - 1 && t >= stops[i + 1].arrive - 1e-6) i++
  const from = stops[i].arrive
  const to = stops[i + 1]?.arrive ?? 1
  return {
    after: path.points[i].id,
    k: to > from ? rounded(clamp((t - from) / (to - from), 0, 1)) : 0,
  }
}

/** The look keys with their times, in order. */
export function listLookKeys(
  path: PathValue,
): Array<{key: PathLookKey; time: number}> {
  const {timing} = getPathSampler(path)
  return path.look
    .flatMap((key) => {
      const time = timeOfLookKey(key, path.points, timing)
      return time === undefined ? [] : [{key, time}]
    })
    .sort((a, b) => a.time - b.time)
}

const withSortedLook = (path: PathValue): PathValue => ({
  ...path,
  look: listLookKeys(path).map(({key}) => key),
})

/** Looks at `to` at a time. Before the first key ever, the path keeps looking ahead. */
export function addLookKey(
  path: PathValue,
  time: number,
  to: PathLookTarget,
): {path: PathValue; id: string} {
  const id = newId(path)
  const look = [...path.look, {id, ...anchorAt(path, time), to}]
  if (path.look.length === 0 && time > 0.01) {
    const start: PathLookKey = {
      id: newId({...path, look}),
      after: path.points[0].id,
      k: 0,
      to: {type: 'ahead'},
    }
    look.unshift(start)
  }
  return {path: withSortedLook({...path, look}), id}
}

export const updateLookKey = (
  path: PathValue,
  id: string,
  patch: Partial<Omit<PathLookKey, 'id'>>,
): PathValue => ({
  ...path,
  look: path.look.map((key) => {
    if (key.id !== id) return key
    const next = {...key, ...patch}
    if (next.ease === undefined) delete next.ease
    if (next.turn === undefined) delete next.turn
    return next
  }),
})

export const moveLookKey = (
  path: PathValue,
  id: string,
  time: number,
): PathValue => withSortedLook(updateLookKey(path, id, anchorAt(path, time)))

/**
 * Moves a look key and the one after it by the same time, which keeps how long
 * the turn between them takes. They stay between the keys around them.
 */
export function moveLookSpan(
  path: PathValue,
  id: string,
  shift: number,
): PathValue {
  const keys = listLookKeys(path)
  const i = keys.findIndex(({key}) => key.id === id)
  const from = keys[i]
  const to = keys[i + 1]
  if (!from || !to) return path
  const before = keys[i - 1]
  const after = keys[i + 2]
  const min = (before ? before.time + MIN_GAP : 0) - from.time
  const max = (after ? after.time - MIN_GAP : 1) - to.time
  const by = clamp(shift, Math.min(0, min), Math.max(0, max))
  return withSortedLook(
    [from, to].reduce(
      (result, {key, time}) =>
        updateLookKey(result, key.id, anchorAt(path, time + by)),
      path,
    ),
  )
}

export const removeLookKey = (path: PathValue, id: string): PathValue => ({
  ...path,
  look: path.look.filter((key) => key.id !== id),
})

// --- The whole path ----------------------------------------------------------

/**
 * The line of `shape`, with the times, waits and look of `path`: for a line that
 * was changed in the code or in Blender. Points are matched by id, and what
 * belongs to a point that is gone goes to the nearest one.
 */
export function withShapeOf(path: PathValue, shape: PathValue): PathValue {
  const sameIds =
    shape.points.length === path.points.length &&
    shape.points.every((p) => indexOfPoint(path, p.id) >= 0)
  const oldFor = new Map<string, PathPoint>()
  if (sameIds) {
    for (const p of path.points) oldFor.set(p.id, p)
  } else {
    for (const old of path.points) {
      if (old.at === undefined && old.hold === undefined) continue
      const free = shape.points.filter((p) => !oldFor.has(p.id))
      if (free.length === 0) break
      const nearest = free.reduce((a, b) =>
        distanceBetween(b.pos, old.pos) < distanceBetween(a.pos, old.pos)
          ? b
          : a,
      )
      oldFor.set(nearest.id, old)
    }
  }
  const next: PathValue = {
    ...path,
    closed: shape.closed,
    points: shape.points.map((p) => {
      const {at, hold} = oldFor.get(p.id) ?? {}
      return {
        ...without(p, 'at', 'hold'),
        ...(at === undefined ? {} : {at}),
        ...(hold === undefined ? {} : {hold}),
      }
    }),
  }
  return sameIds ? next : withLookTimesOf(path, next)
}

/** Whether two paths have the same line, whatever their times. */
export const hasSameShape = (a: PathValue, b: PathValue): boolean => {
  const shapeOf = ({closed, points}: PathValue) =>
    JSON.stringify([closed, points.map((p) => [p.pos, p.in, p.out])])
  return shapeOf(a) === shapeOf(b)
}
