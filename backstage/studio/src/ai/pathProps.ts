/**
 * Props of type `path` for the AI tools: what to know to write one, and checks
 * that say what is wrong. `toPathValue()` leaves out what it can't read, which
 * would lose a look key without the agent noticing.
 */
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {getPathSampler} from '@unseenco/backstage-shared/paths/createPathSampler'
import {anchorAt, listLookKeys} from '@unseenco/backstage-shared/paths/editPath'
import {
  isPathValue,
  toPathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
import type {
  PathLookTarget,
  PathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
import {jsonEqual} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {getUserObjects} from './addresses'
import {resolveEasing} from './easing'
import {AiToolError, didYouMean} from './errors'

export const PATH_FORMAT = [
  'A path for a camera or object to move along, played by a clip (addClip). It has no keyframes: change it with setStatic, giving only the fields that change. points and look are replaced whole, so give all of their items, with the ids they have.',
  'All times go from 0 to 1 over the clip that plays it: (seconds - clip start) / clip duration.',
  'points: [{id, pos: [x, y, z], at?, hold?, in?, out?}]. at: when to arrive (left out: from the distance). hold: how long to wait there, also from 0 to 1. in, out: Bézier handles relative to the point (left out: a smooth curve).',
  'look: [{id, to, after, k, ease?, turn?}], what to look at from then on. to: {type: "ahead", distance?} along the path, {type: "point", pos}, {type: "object", key} with an object key of the same sheet, or {type: "angle", yaw, pitch, roll?} in radians. At a key it looks exactly there, and from each key to the next it turns gradually. So to look at something for a while, give it two keys: [{time: 0.3, to: X}, {time: 0.6, to: X}, {time: 0.7, to: {type: "ahead"}}] looks at X from 0.3 to 0.6, and one key at 0.3 would turn away at once. Before the first key it looks at the target of that key, so start with a key at 0 for what comes before. There is no need to work out angles to check this. When: k (0 to 1) of the way in time from the point with id "after" to the next point, or give time instead of after and k. ease: how it turns to the next key, as for easing elsewhere, or "hold" to cut. turn: "left" or "right" to not take the shortest way.',
  'closed: ends at its first point. timing: "points" uses at and hold, "even" keeps one speed. easeIn, easeOut: shares of the clip to speed up and slow down in, 0 to 1. lean: how far to lean into corners, 0 is level and 1 is 100% in Studio.',
  'pathTimes, next to the value, says when it gets to each point and look key.',
].join(' ')

/** When a path is at its points and look keys, by id. */
export function pathTimes(
  value: unknown,
): {points: Record<string, number>; look: Record<string, number>} | undefined {
  if (!isBackstageLiteStudio()) {
    if (!isPathValue(value)) return undefined
    const {stops} = getPathSampler(value).timing
    const rounded = (time: number) => Math.round(time * 1e4) / 1e4
    return {
      points: Object.fromEntries(
        value.points.map(({id}, i) => [id, rounded(stops[i].arrive)]),
      ),
      look: Object.fromEntries(
        listLookKeys(value).map(({key, time}) => [key.id, rounded(time)]),
      ),
    }
  }
  return undefined
}

/** More look keys than this are only counted. */
const MAX_LISTED_KEYS = 8

/**
 * What an edit made, for the person and for the agent to check. It spells out
 * the turns between look keys, which agents forget about.
 */
export function describePath(path: PathValue): string {
  const {points, look} = path
  const start = `a path of ${points.length} points`
  if (look.length === 0) return `${start}, looking ahead`
  if (!isBackstageLiteStudio()) {
    if (look.length <= MAX_LISTED_KEYS) {
      const keys = listLookKeys(path)
      const steps = keys.map(({key, time}, i) => {
        const at = Math.round(time * 1000) / 1000
        const target = nameOfLookTarget(key.to)
        const before = keys[i - 1]?.key
        if (!before) return `looks ${target} at ${at}`
        if (jsonEqual(before.to, key.to)) return `stays on it until ${at}`
        return before.ease === 'hold'
          ? `cuts to look ${target} at ${at}`
          : `turns gradually to look ${target} at ${at}`
      })
      return `${start} that ${steps.join(', ')}`
    }
  }
  return `${start} and ${look.length} look ${look.length === 1 ? 'key' : 'keys'}`
}

function nameOfLookTarget(to: PathLookTarget): string {
  switch (to.type) {
    case 'ahead':
      return 'ahead'
    case 'point':
      return `at (${to.pos.join(', ')})`
    case 'object':
      return `at ${to.key}`
    case 'angle':
      return 'at an angle'
  }
}

type Fields = Record<string, unknown>

const isFields = (v: unknown): v is Fields =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const isVec3 = (v: unknown) =>
  Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n))

const PATH_FIELDS = [
  'type',
  'points',
  'look',
  'closed',
  'timing',
  'easeIn',
  'easeOut',
  'lean',
]
const POINT_FIELDS = ['id', 'pos', 'in', 'out', 'at', 'hold']
const LOOK_FIELDS = ['id', 'after', 'k', 'time', 'to', 'ease', 'turn']
const TARGET_FIELDS: Record<string, string[]> = {
  ahead: ['type', 'distance'],
  point: ['type', 'pos'],
  object: ['type', 'key'],
  angle: ['type', 'yaw', 'pitch', 'roll'],
}

const invalid = (path: string, message: string, hint?: string) =>
  new AiToolError('INVALID_VALUE', message, {path, hint})

function assertFields(fields: Fields, known: string[], path: string) {
  for (const key of Object.keys(fields)) {
    if (known.includes(key)) continue
    throw invalid(
      `${path}.${key}`,
      `There is no "${key}" here`,
      `Fields: ${known.join(', ')}`,
    )
  }
}

function assertNumber(
  fields: Fields,
  key: string,
  [min, max]: [min: number, max: number],
  path: string,
) {
  const value = fields[key]
  if (value === undefined) return
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw invalid(`${path}.${key}`, 'Expected a finite number')
  }
  if (value < min || value > max) {
    throw new AiToolError(
      'OUT_OF_RANGE',
      `${value} is outside the range ${min} to ${max}`,
      {path: `${path}.${key}`},
    )
  }
}

function assertOneOf(
  fields: Fields,
  key: string,
  options: unknown[],
  path: string,
) {
  if (fields[key] === undefined || options.includes(fields[key])) return
  throw invalid(
    `${path}.${key}`,
    `Expected ${options.map((o) => JSON.stringify(o)).join(' or ')}`,
  )
}

/** Ids are optional, but two of the same would get mixed up. */
function assertIds(items: unknown[], path: string) {
  const seen = new Set<unknown>()
  items.forEach((item, i) => {
    const id = isFields(item) ? item.id : undefined
    if (id === undefined) return
    if (typeof id !== 'string' || id === '' || seen.has(id)) {
      throw invalid(`${path}.${i}.id`, 'Expected an id that no other one has')
    }
    seen.add(id)
  })
}

function assertPoints(points: unknown, path: string) {
  if (!Array.isArray(points) || points.length < 2) {
    throw invalid(
      path,
      'Expected at least two points',
      'points is replaced whole: give all of them.',
    )
  }
  let lastAt = 0
  points.forEach((point: unknown, i) => {
    const at = `${path}.${i}`
    if (isVec3(point)) return
    if (!isFields(point)) throw invalid(at, 'Expected {id, pos: [x, y, z]}')
    assertFields(point, POINT_FIELDS, at)
    if (!isVec3(point.pos)) {
      throw invalid(`${at}.pos`, 'Expected [x, y, z], three numbers')
    }
    for (const side of ['in', 'out']) {
      if (point[side] !== undefined && !isVec3(point[side])) {
        throw invalid(`${at}.${side}`, 'Expected [x, y, z], three numbers')
      }
    }
    assertNumber(point, 'at', [0, 1], at)
    assertNumber(point, 'hold', [0, 0.95], at)
    if (point.at === undefined || i === 0 || i === points.length - 1) return
    if ((point.at as number) < lastAt) {
      throw invalid(
        `${at}.at`,
        `It would arrive before the point ahead of it, which is at ${lastAt}`,
      )
    }
    lastAt = (point.at as number) + ((point.hold as number) ?? 0)
  })
  assertIds(points, path)
}

function assertTarget(to: unknown, obj: SheetObject, path: string) {
  if (to === 'ahead' || isVec3(to)) return
  const known = isFields(to) ? TARGET_FIELDS[String(to.type)] : undefined
  if (!isFields(to) || !known) {
    throw invalid(
      path,
      'Expected something to look at',
      'One of {type: "ahead"}, {type: "point", pos: [x, y, z]}, {type: "object", key} and {type: "angle", yaw, pitch}.',
    )
  }
  assertFields(to, known, path)
  switch (to.type) {
    case 'point':
      if (!isVec3(to.pos)) {
        throw invalid(`${path}.pos`, 'Expected [x, y, z], three numbers')
      }
      return
    case 'object': {
      const keys = getUserObjects(obj.sheet).map(
        ({address}) => address.objectKey as string,
      )
      if (keys.includes(to.key as string)) return
      throw invalid(
        `${path}.key`,
        `There is no object ${JSON.stringify(to.key)} on the path's sheet`,
        didYouMean(String(to.key), keys),
      )
    }
    case 'angle':
      for (const key of ['yaw', 'pitch']) {
        if (to[key] === undefined) {
          throw invalid(`${path}.${key}`, 'Expected an angle in radians')
        }
      }
      for (const key of ['yaw', 'pitch', 'roll']) {
        assertNumber(to, key, [-1000, 1000], path)
      }
      return
    default:
      assertNumber(to, 'distance', [0, Infinity], path)
  }
}

/** The easing by any name that the other tools take. */
function readEase(ease: unknown, path: string): unknown {
  if (!isBackstageLiteStudio()) {
    const resolved = resolveEasing(ease, path)
    switch (resolved.kind) {
      case 'bezier':
        return resolved.bezier
      case 'hold':
        return 'hold'
      case 'ease':
        return resolved.ease
    }
  }
  return ease
}

function readLook(
  look: unknown,
  /** The path without its look. */
  path: PathValue,
  obj: SheetObject,
  argPath: string,
): unknown[] {
  if (!Array.isArray(look)) {
    throw invalid(argPath, 'Expected a list of look keys')
  }
  const ids = path.points.map(({id}) => id)
  assertIds(look, argPath)
  return look.map((key: unknown, i) => {
    const at = `${argPath}.${i}`
    if (!isFields(key)) throw invalid(at, 'Expected {to, after, k}')
    assertFields(key, LOOK_FIELDS, at)
    assertTarget(key.to, obj, `${at}.to`)
    assertNumber(key, 'k', [0, 1], at)
    assertNumber(key, 'time', [0, 1], at)
    assertOneOf(key, 'turn', ['left', 'right'], at)

    const {time, ...rest} = key
    if (key.ease !== undefined) rest.ease = readEase(key.ease, `${at}.ease`)
    if (time !== undefined) {
      if (key.after !== undefined || key.k !== undefined) {
        throw invalid(`${at}.time`, 'Give time, or after and k, not both')
      }
      if (!isBackstageLiteStudio()) {
        return {...rest, ...anchorAt(path, time as number)}
      }
      throw invalid(`${at}.time`, 'Backstage Lite needs after and k instead')
    }
    if (typeof key.after !== 'string' || !ids.includes(key.after)) {
      throw invalid(
        `${at}.after`,
        `There is no point with the id ${JSON.stringify(key.after)}`,
        `Point ids: ${ids.join(', ')}. If you removed or renamed points, give a new look too.`,
      )
    }
    return rest
  })
}

/** The value to save from what `setStatic` got: the fields that change. */
export function readPathArg(
  obj: SheetObject,
  value: unknown,
  current: unknown,
  argPath: string,
): PathValue {
  if (!isFields(value)) {
    throw invalid(
      argPath,
      'Expected an object with the fields of the path to change',
      `Fields: ${PATH_FIELDS.slice(1).join(', ')}`,
    )
  }
  assertFields(value, PATH_FIELDS, argPath)
  assertOneOf(value, 'type', ['path'], argPath)
  assertOneOf(value, 'closed', [true, false], argPath)
  assertOneOf(value, 'timing', ['points', 'even'], argPath)
  assertNumber(value, 'easeIn', [0, 1], argPath)
  assertNumber(value, 'easeOut', [0, 1], argPath)
  assertNumber(value, 'lean', [-2, 2], argPath)
  if (value.points !== undefined) {
    assertPoints(value.points, `${argPath}.points`)
  }

  const merged: Fields = {...(isPathValue(current) ? current : {}), ...value}
  const path = toPathValue({...merged, look: []})
  if (!path) throw invalid(`${argPath}.points`, 'Expected at least two points')
  const look = readLook(merged.look ?? [], path, obj, `${argPath}.look`)
  return toPathValue({...path, look})!
}
