/**
 * Validates a project state file against `projectStateSchema` plus the rules
 * a schema can't express. Used by `backstage validate` and by the dev
 * server's `PUT /__backstage/state/:id`.
 *
 * Problems are reported with JSON-pointer paths. Unknown properties are
 * warnings, not errors, so an older or newer Studio never has its own saves
 * rejected.
 */
import {projectStateSchema} from './stateSchema'

/** State format versions this build reads (`definitionVersion`). */
export const SUPPORTED_DEFINITION_VERSIONS = ['0.4.0']

export type StateProblem = {
  /** JSON pointer, e.g. `/sheetsById/Main/sequencesById/default/length`. */
  path: string
  message: string
  severity: 'error' | 'warning'
}

export type StateValidation = {
  ok: boolean
  errors: StateProblem[]
  warnings: StateProblem[]
}

type Schema = {
  type?: string
  required?: string[]
  properties?: Record<string, Schema>
  additionalProperties?: Schema | boolean
  items?: Schema
  minItems?: number
  maxItems?: number
  minLength?: number
  enum?: unknown[]
  const?: unknown
  oneOf?: Schema[]
  discriminator?: string
  minimum?: number
  maximum?: number
  exclusiveMinimum?: number
}

const escapePointer = (key: string) =>
  key.replace(/~/g, '~0').replace(/\//g, '~1')

function typeOf(value: unknown) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function checkSchema(
  value: unknown,
  schema: Schema,
  at: string,
  out: StateProblem[],
) {
  const error = (message: string, path = at) =>
    out.push({path: path || '/', message, severity: 'error'})

  if (schema.const !== undefined && value !== schema.const) {
    return error(`must be ${JSON.stringify(schema.const)}`)
  }
  if (schema.enum && !schema.enum.includes(value)) {
    return error(
      `must be one of ${schema.enum.map((v) => JSON.stringify(v)).join(', ')}`,
    )
  }
  if (schema.oneOf) {
    const key = schema.discriminator
    const tag =
      key && value && typeof value === 'object'
        ? (value as Record<string, unknown>)[key]
        : undefined
    const match = schema.oneOf.find(
      (option) => key && option.properties?.[key]?.const === tag,
    )
    if (!match) {
      const allowed = schema.oneOf
        .map((o) => JSON.stringify(o.properties?.[key ?? '']?.const))
        .join(', ')
      return error(`${key} must be one of ${allowed}`, `${at}/${key}`)
    }
    return checkSchema(value, match, at, out)
  }
  if (schema.type) {
    const actual = typeOf(value)
    const ok =
      schema.type === 'number'
        ? actual === 'number' && Number.isFinite(value as number)
        : schema.type === 'integer'
          ? Number.isInteger(value)
          : actual === schema.type
    if (!ok) {
      const article = /^[aeiou]/.test(schema.type) ? 'an' : 'a'
      return error(`must be ${article} ${schema.type}, got ${actual}`)
    }
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      error(`must be ≥ ${schema.minimum}`)
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      error(`must be ≤ ${schema.maximum}`)
    }
    if (
      schema.exclusiveMinimum !== undefined &&
      value <= schema.exclusiveMinimum
    ) {
      error(`must be > ${schema.exclusiveMinimum}`)
    }
  }
  if (
    typeof value === 'string' &&
    schema.minLength &&
    value.length < schema.minLength
  ) {
    error('must not be empty')
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      error(`must have at least ${schema.minItems} item(s)`)
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      error(`must have at most ${schema.maxItems} item(s)`)
    }
    if (schema.items) {
      value.forEach((item, i) =>
        checkSchema(item, schema.items!, `${at}/${i}`, out),
      )
    }
  }
  if (schema.type === 'object' && value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const key of schema.required ?? []) {
      if (!(key in record)) error(`is missing required property "${key}"`)
    }
    for (const [key, child] of Object.entries(record)) {
      const path = `${at}/${escapePointer(key)}`
      const propSchema = schema.properties?.[key]
      if (propSchema) checkSchema(child, propSchema, path, out)
      else if (schema.additionalProperties === false) {
        out.push({
          path,
          message: 'is not a known property',
          severity: 'warning',
        })
      } else if (typeof schema.additionalProperties === 'object') {
        checkSchema(child, schema.additionalProperties, path, out)
      }
    }
  }
}

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec =>
  !!v && typeof v === 'object' && !Array.isArray(v)
const entries = (v: unknown) => (isRec(v) ? Object.entries(v) : [])

/** Rules beyond the schema: track wiring, keyframe ids, handles. */
function checkSequence(sequence: unknown, at: string, out: StateProblem[]) {
  for (const [objectKey, tracks] of entries(
    isRec(sequence) ? sequence.tracksByObject : undefined,
  )) {
    if (!isRec(tracks)) continue
    const objectAt = `${at}/tracksByObject/${escapePointer(objectKey)}`
    const trackData = isRec(tracks.trackData) ? tracks.trackData : {}
    const referenced = new Set<string>()
    for (const [propPath, trackId] of entries(tracks.trackIdByPropPath)) {
      if (typeof trackId !== 'string') continue
      referenced.add(trackId)
      if (!(trackId in trackData)) {
        out.push({
          path: `${objectAt}/trackIdByPropPath/${escapePointer(propPath)}`,
          message: `points at track "${trackId}", which is not in trackData`,
          severity: 'error',
        })
      }
    }
    for (const [trackId, track] of Object.entries(trackData)) {
      const trackAt = `${objectAt}/trackData/${escapePointer(trackId)}`
      // Clips are in `trackData` only, by design.
      const isClip =
        isRec(track) &&
        (track.type === 'GsapClipTrack' || track.type === 'SequenceClipTrack')
      if (!referenced.has(trackId) && !isClip) {
        out.push({
          path: trackAt,
          message: 'is not referenced from trackIdByPropPath',
          severity: 'warning',
        })
      }
      if (!isRec(track) || !Array.isArray(track.keyframes)) continue
      const seen = new Map<string, number>()
      track.keyframes.forEach((keyframe, i) => {
        if (!isRec(keyframe)) return
        const keyframeAt = `${trackAt}/keyframes/${i}`
        if (typeof keyframe.id === 'string') {
          if (seen.has(keyframe.id)) {
            out.push({
              path: `${keyframeAt}/id`,
              message: `duplicates the id of keyframe ${seen.get(
                keyframe.id,
              )} in this track`,
              severity: 'error',
            })
          } else seen.set(keyframe.id, i)
        }
        if (Array.isArray(keyframe.handles)) {
          for (const i of [0, 2]) {
            const x = keyframe.handles[i]
            if (typeof x === 'number' && (x < 0 || x > 1)) {
              out.push({
                path: `${keyframeAt}/handles/${i}`,
                message: 'x handles must be within 0–1',
                severity: 'error',
              })
            }
          }
        }
      })
    }
  }
}

/**
 * Checks a parsed project state file. `ok` is false when there are errors;
 * warnings (unknown properties, unreferenced tracks) never fail it.
 *
 * @example
 * ```ts
 * import {validateProjectState, formatStateProblems} from '@unseenco/backstage/dev-server'
 *
 * const result = validateProjectState(JSON.parse(text))
 * if (!result.ok) throw new Error(formatStateProblems(result.errors))
 * ```
 */
export function validateProjectState(state: unknown): StateValidation {
  const problems: StateProblem[] = []
  checkSchema(state, projectStateSchema as Schema, '', problems)
  if (isRec(state)) {
    if (
      typeof state.definitionVersion === 'string' &&
      !SUPPORTED_DEFINITION_VERSIONS.includes(state.definitionVersion)
    ) {
      problems.push({
        path: '/definitionVersion',
        message: `"${
          state.definitionVersion
        }" is not supported (expected ${SUPPORTED_DEFINITION_VERSIONS.join(
          ' or ',
        )})`,
        severity: 'error',
      })
    }
    for (const [sheetId, sheet] of entries(state.sheetsById)) {
      if (!isRec(sheet)) continue
      const sheetAt = `/sheetsById/${escapePointer(sheetId)}`
      if (sheet.sequence !== undefined)
        checkSequence(sheet.sequence, `${sheetAt}/sequence`, problems)
      for (const [variant, sequence] of entries(sheet.sequencesById)) {
        checkSequence(
          sequence,
          `${sheetAt}/sequencesById/${escapePointer(variant)}`,
          problems,
        )
      }
    }
  }
  const errors = problems.filter((p) => p.severity === 'error')
  const warnings = problems.filter((p) => p.severity === 'warning')
  return {ok: errors.length === 0, errors, warnings}
}

/** One `pointer: message` line per problem. */
export function formatStateProblems(problems: StateProblem[]) {
  return problems.map((p) => `${p.path}: ${p.message}`).join('\n')
}
