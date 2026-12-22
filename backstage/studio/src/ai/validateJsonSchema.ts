// A small JSON Schema validator for the subset `toolDefinitions.ts` uses.
// Dependency-free, like the definitions, so the dev server and the Worker can
// share it.

import type {JsonSchema, JsonSchemaType} from './toolDefinitions'

export type SchemaViolation = {
  /** Dotted path into the arguments, e.g. "keyframes.0.time". Empty for the root. */
  path: string
  message: string
}

function typeOf(value: unknown): JsonSchemaType | 'undefined' | 'other' {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  switch (typeof value) {
    case 'string':
      return 'string'
    case 'boolean':
      return 'boolean'
    case 'number':
      return 'number'
    case 'object':
      return 'object'
    case 'undefined':
      return 'undefined'
    default:
      return 'other'
  }
}

function matchesType(value: unknown, type: JsonSchemaType): boolean {
  const actual = typeOf(value)
  if (type === 'integer') {
    return actual === 'number' && Number.isInteger(value)
  }
  if (type === 'number') {
    return actual === 'number' && Number.isFinite(value as number)
  }
  return actual === type
}

function joinPath(base: string, key: string | number): string {
  return base === '' ? String(key) : `${base}.${key}`
}

/** Returns the first violation, or undefined when the value matches. */
export function validateJsonSchema(
  schema: JsonSchema,
  value: unknown,
  path = '',
): SchemaViolation | undefined {
  if (schema.anyOf) {
    const violations = schema.anyOf.map((s) =>
      validateJsonSchema(s, value, path),
    )
    if (violations.every((v) => v !== undefined)) {
      // Report the branch whose type matched, as it is the most specific.
      const typed = schema.anyOf.findIndex(
        (s) =>
          s.type !== undefined &&
          (Array.isArray(s.type) ? s.type : [s.type]).some((t) =>
            matchesType(value, t),
          ),
      )
      if (typed !== -1) return violations[typed]
      return {
        path,
        message: schema.description
          ? `Expected ${schema.description}`
          : 'Value does not match any allowed form',
      }
    }
  }

  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type]
    if (!types.some((t) => matchesType(value, t))) {
      const actual = typeOf(value)
      return {
        path,
        message:
          actual === 'number' && !Number.isFinite(value as number)
            ? 'Expected a finite number'
            : `Expected ${types.join(' or ')}, got ${actual}`,
      }
    }
  }

  if (schema.enum && !schema.enum.includes(value as never)) {
    return {
      path,
      message: `Expected one of ${schema.enum
        .map((e) => JSON.stringify(e))
        .join(', ')}`,
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      return {path, message: `Must be at least ${schema.minimum}`}
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      return {path, message: `Must be at most ${schema.maximum}`}
    }
    if (
      schema.exclusiveMinimum !== undefined &&
      value <= schema.exclusiveMinimum
    ) {
      return {
        path,
        message: `Must be greater than ${schema.exclusiveMinimum}`,
      }
    }
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      return {
        path,
        message: `Must have at least ${schema.minLength} characters`,
      }
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      return {path, message: `Must have at most ${schema.maxLength} characters`}
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      return {path, message: `Must have at least ${schema.minItems} items`}
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      return {path, message: `Must have at most ${schema.maxItems} items`}
    }
    if (schema.items) {
      for (let i = 0; i < value.length; i++) {
        const v = validateJsonSchema(schema.items, value[i], joinPath(path, i))
        if (v) return v
      }
    }
  }

  if (typeOf(value) === 'object') {
    const obj = value as Record<string, unknown>
    for (const key of schema.required ?? []) {
      if (obj[key] === undefined) {
        return {path: joinPath(path, key), message: 'Required'}
      }
    }
    const props = schema.properties ?? {}
    for (const key of Object.keys(obj)) {
      const propSchema = props[key]
      if (!propSchema) {
        if (schema.additionalProperties === false) {
          const known = Object.keys(props)
          return {
            path: joinPath(path, key),
            message: `Unknown argument${
              known.length > 0 ? `; expected one of ${known.join(', ')}` : ''
            }`,
          }
        }
        continue
      }
      if (obj[key] === undefined) continue
      const v = validateJsonSchema(propSchema, obj[key], joinPath(path, key))
      if (v) return v
    }
  }

  return undefined
}
