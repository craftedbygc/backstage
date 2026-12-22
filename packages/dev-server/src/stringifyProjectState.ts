/**
 * Studio has its own copy in `backstage/shared/src/utils/stringifyProjectState.ts`,
 * as this package can't import the private shared package at runtime.
 * `stringifyProjectState.test.ts` keeps them equal.
 */
type Json = null | boolean | number | string | Json[] | {[key: string]: Json}

/**
 * A project state as the text of its file: indented JSON, but with each
 * keyframe on one line, so a changed keyframe is one changed line in git.
 * Parses to the same value as `JSON.stringify(state)`.
 */
export function stringifyProjectState(state: unknown): string {
  // Through JSON first, so only plain JSON values are left to print.
  return print(JSON.parse(JSON.stringify(state)), '')
}

function print(value: Json, indent: string): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  const inner = indent + '  '
  const isArray = Array.isArray(value)
  const items = isArray
    ? value.map((item) => inner + print(item, inner))
    : Object.entries(value).map(
        ([key, item]) =>
          `${inner}${JSON.stringify(key)}: ${
            key === 'keyframes' && Array.isArray(item)
              ? printLines(item, inner)
              : print(item, inner)
          }`,
      )
  const [open, close] = isArray ? '[]' : '{}'
  return items.length === 0
    ? open + close
    : `${open}\n${items.join(',\n')}\n${indent}${close}`
}

/** An array with one compact item per line. */
function printLines(items: Json[], indent: string): string {
  if (items.length === 0) return '[]'
  const lines = items.map((item) => `${indent}  ${JSON.stringify(item)}`)
  return `[\n${lines.join(',\n')}\n${indent}]`
}
