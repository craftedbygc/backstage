import {getSetting} from '@unseenco/backstage/studio/settings/settings'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {
  getPropConfigByPath,
  isPropConfigComposite,
} from '@unseenco/backstage-shared/propTypes/utils'
import {
  gradientToJson,
  toGradient,
} from '@unseenco/backstage-shared/gradients/gradient'
import type {GradientInput} from '@unseenco/backstage-shared/gradients/gradient'
import type {SerializableValue} from '@unseenco/backstage-shared/utils/types'
import {cloneDeepSerializableAndPrune} from '@unseenco/backstage/studio/utils/cloneDeepSerializableAndPrune'
import {AiToolError, didYouMean} from './errors'
import {PATH_FORMAT} from './pathProps'

const GRADIENT_FORMAT =
  '[{color, at}, …], 2 or more. color is {r, g, b, a}, each from 0 to 1, or "#rrggbb". at is where it is, from 0 to 1'

export type Json =
  null | boolean | number | string | Json[] | {[key: string]: Json}

export function parseDottedPath(propPath: string): string[] {
  return propPath.split('.').filter((s) => s !== '')
}

export function dotted(path: ReadonlyArray<string | number>): string {
  return path.join('.')
}

/** Every prop under `conf`, compound ones included, depth first. */
export function* walkProps(
  conf: PropTypeConfig,
  prefix: string[] = [],
): Generator<{path: string[]; conf: PropTypeConfig}, void, void> {
  if (conf.type !== 'compound') return
  for (const key of Object.keys(conf.props)) {
    const child = conf.props[key] as PropTypeConfig
    const path = [...prefix, key]
    yield {path, conf: child}
    yield* walkProps(child, path)
  }
}

export function isLeafProp(conf: PropTypeConfig): boolean {
  return conf.type !== 'compound' && conf.type !== 'enum'
}

/** Rounds floats so values read well and stay short. */
function roundNumber(n: number): number {
  return Math.abs(n) >= 1e6 ? n : Math.round(n * 1e4) / 1e4
}

/** A deep copy that holds only JSON values. Functions and the like are dropped. */
export function toJsonSafe(value: unknown, depth = 0): Json | undefined {
  if (value === null) return null
  switch (typeof value) {
    case 'number':
      return Number.isFinite(value) ? roundNumber(value) : null
    case 'string':
    case 'boolean':
      return value
    case 'object': {
      if (depth > 12) return undefined
      if (Array.isArray(value)) {
        return value.map((v) => toJsonSafe(v, depth + 1) ?? null)
      }
      const out: {[key: string]: Json} = {}
      for (const key of Object.keys(value as object)) {
        const v = toJsonSafe((value as Record<string, unknown>)[key], depth + 1)
        if (v !== undefined) out[key] = v
      }
      return out
    }
    default:
      return undefined
  }
}

/**
 * The JSON-safe schema of a prop config for Claude: type, label, default,
 * range, precision, enum values, compound children, colour format.
 */
export function propSchema(conf: PropTypeConfig): {[key: string]: Json} {
  const out: {[key: string]: Json} = {type: conf.type}
  if (conf.label) out.label = conf.label
  if (!isPropConfigComposite(conf) && conf.custom) {
    out.custom = conf.custom.name
    if (conf.custom.format) out.format = conf.custom.format
  }
  switch (conf.type) {
    case 'number':
      out.default = toJsonSafe(conf.default) ?? null
      if (conf.range) out.range = [conf.range[0], conf.range[1]]
      out.precision = conf.precision ?? getSetting('numberPrecision')
      if (conf.display === 'degrees') {
        out.unit = 'radians'
        out.shownAs = 'degrees'
      }
      break
    case 'boolean':
    case 'string':
      out.default = conf.default
      break
    case 'stringLiteral':
      out.default = conf.default
      out.values = toJsonSafe(conf.valuesAndLabels) ?? {}
      break
    case 'rgba':
      out.default = toJsonSafe(conf.default) ?? null
      out.format = '{r, g, b, a}, each from 0 to 1'
      break
    case 'gradient':
      out.default = toJsonSafe(conf.default) ?? null
      out.format = GRADIENT_FORMAT
      break
    case 'path':
      out.default = toJsonSafe(conf.default) ?? null
      out.format = PATH_FORMAT
      break
    case 'custom':
      out.default = toJsonSafe(conf.default) ?? null
      break
    case 'image':
    case 'file':
      out.editable = false
      break
    case 'compound': {
      const props: {[key: string]: Json} = {}
      for (const key of Object.keys(conf.props)) {
        props[key] = propSchema(conf.props[key] as PropTypeConfig)
      }
      out.props = props
      break
    }
    case 'enum':
      out.cases = Object.keys(conf.cases)
      out.defaultCase = conf.defaultCase
      out.editable = false
      break
    default: {
      const exhaustive: never = conf
      void exhaustive
    }
  }
  return out
}

export function resolvePropPath(
  obj: SheetObject,
  propPath: string,
  argPath = 'propPath',
): {path: string[]; conf: PropTypeConfig} {
  const path = parseDottedPath(propPath)
  const config = obj.template.staticConfig
  const conf = path.length > 0 ? getPropConfigByPath(config, path) : undefined
  if (!conf) {
    const known = [...walkProps(config)].map((p) => dotted(p.path))
    // Case-insensitive match before giving up.
    const lower = propPath.toLowerCase()
    const ci = known.filter((k) => k.toLowerCase() === lower)
    if (ci.length === 1) {
      const p = parseDottedPath(ci[0])
      return {path: p, conf: getPropConfigByPath(config, p)!}
    }
    throw new AiToolError(
      'PROP_NOT_FOUND',
      `Object "${obj.address.objectKey}" has no prop "${propPath}"`,
      {path: argPath, hint: didYouMean(propPath, known)},
    )
  }
  return {path, conf}
}

/** Parses "#rgb", "#rrggbb" or "#rrggbbaa" into channels from 0 to 1. */
function parseHexColor(
  s: string,
): undefined | Record<'r' | 'g' | 'b' | 'a', number> {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s.trim())
  if (!m) return undefined
  let hex = m[1]
  if (hex.length === 3) hex = hex.replace(/./g, (c) => c + c)
  const n = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255
  return {r: n(0), g: n(2), b: n(4), a: hex.length === 8 ? n(6) : 1}
}

/**
 * Some agents send objects and numbers as JSON text. That can only mean the
 * value itself, unless the prop holds text.
 */
export function readJsonText(conf: PropTypeConfig, value: unknown): unknown {
  if (typeof value !== 'string') return value
  if (conf.type === 'string' || conf.type === 'stringLiteral') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

/**
 * Checks a value against a simple prop's schema and returns what to store.
 * Throws an AiToolError the model can correct from.
 */
export function validateLeafValue(
  conf: PropTypeConfig,
  arg: unknown,
  argPath: string,
): SerializableValue {
  if (isPropConfigComposite(conf) || !conf.custom) {
    return validateValueOfType(conf, arg, argPath)
  }
  const {name, format} = conf.custom
  // Text that looks like JSON can also be the value itself, if it is a string
  const candidates =
    conf.type === 'custom'
      ? [readJsonText(conf, arg), arg]
      : [validateValueOfType(conf, arg, argPath)]
  for (const value of candidates) {
    const sanitized = conf.deserializeAndSanitize(value)
    if (sanitized !== undefined) {
      return cloneDeepSerializableAndPrune(sanitized) as SerializableValue
    }
  }
  throw new AiToolError('INVALID_VALUE', `Not a valid "${name}" value`, {
    path: argPath,
    hint: format
      ? `Format: ${format}`
      : `Its default is ${JSON.stringify(conf.default)}`,
  })
}

function validateValueOfType(
  conf: PropTypeConfig,
  arg: unknown,
  argPath: string,
): SerializableValue {
  const value = readJsonText(conf, arg)
  const invalid = (message: string, hint?: string) =>
    new AiToolError('INVALID_VALUE', message, {path: argPath, hint})

  switch (conf.type) {
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw invalid('Expected a finite number')
      }
      if (conf.range && (value < conf.range[0] || value > conf.range[1])) {
        throw new AiToolError(
          'OUT_OF_RANGE',
          `${value} is outside the range ${conf.range[0]} to ${conf.range[1]}`,
          {path: argPath},
        )
      }
      return value
    }
    case 'boolean':
      if (typeof value !== 'boolean') throw invalid('Expected true or false')
      return value
    case 'string':
      if (typeof value !== 'string') throw invalid('Expected a string')
      if (value.length > 10000) throw invalid('String is too long')
      return value
    case 'stringLiteral': {
      const values: string[] = Object.keys(conf.valuesAndLabels)
      if (typeof value === 'string') {
        if (values.includes(value)) return value
        const lower = value.toLowerCase()
        const match = values.find(
          (v) =>
            v.toLowerCase() === lower ||
            String(
              (conf.valuesAndLabels as Record<string, string>)[v],
            ).toLowerCase() === lower,
        )
        if (match !== undefined) return match
      }
      throw invalid(
        `Expected one of ${values.map((v) => JSON.stringify(v)).join(', ')}`,
      )
    }
    case 'rgba': {
      let rgba: Record<string, unknown> | undefined
      if (typeof value === 'string') {
        rgba = parseHexColor(value)
      } else if (value && typeof value === 'object' && !Array.isArray(value)) {
        rgba = {a: 1, ...(value as Record<string, unknown>)}
      }
      if (!rgba) {
        throw invalid(
          'Expected a colour',
          'Use {r, g, b, a} with each channel from 0 to 1, or "#rrggbb".',
        )
      }
      const out: Record<'r' | 'g' | 'b' | 'a', number> = {
        r: 0,
        g: 0,
        b: 0,
        a: 1,
      }
      for (const ch of ['r', 'g', 'b', 'a'] as const) {
        const c = rgba[ch]
        if (typeof c !== 'number' || !Number.isFinite(c) || c < 0 || c > 1) {
          throw invalid(
            `Channel "${ch}" must be a number from 0 to 1`,
            'Channels are 0 to 1, not 0 to 255.',
          )
        }
        out[ch] = c
      }
      return out
    }
    case 'gradient': {
      const isInRange = (n: unknown) =>
        typeof n === 'number' && n >= 0 && n <= 1
      const gradient = toGradient(value)
      if (
        !gradient ||
        !(value as GradientInput).every(
          ({at, color}) =>
            isInRange(at) &&
            (typeof color === 'string' ||
              Object.values(color).every(isInRange)),
        )
      ) {
        throw invalid('Expected a gradient', `Use ${GRADIENT_FORMAT}.`)
      }
      return gradientToJson(gradient)
    }
    // `readPathArg()` reads these: it needs the rest of the path
    case 'path':
    case 'image':
    case 'file':
    case 'custom':
    case 'compound':
    case 'enum':
      throw new AiToolError(
        'UNSUPPORTED',
        `Props of type "${conf.type}" can't be edited by these tools`,
        {path: argPath},
      )
    default: {
      const exhaustive: never = conf
      return exhaustive
    }
  }
}
