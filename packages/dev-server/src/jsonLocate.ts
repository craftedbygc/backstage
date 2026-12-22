/** A 1-based position in a text file, as editors take it. */
export type TextPosition = {line: number; column: number}

type Container = {
  kind: 'object' | 'array'
  /** The key this container is the value of; null for the root and array items. */
  key: string | null
}

/**
 * Finds where the deepest existing prefix of `keyPath` is in a JSON text: the
 * position of that prefix's last key. For `['a', 'b', 'c']` in a file that has
 * `a.b` but no `c`, it returns where `"b"` is, with `depth` 2.
 *
 * Only object keys are addressed. Returns undefined when not even the first
 * key exists.
 */
export function locateJsonPath(
  text: string,
  keyPath: string[],
): (TextPosition & {depth: number}) | undefined {
  const containers: Container[] = []
  // The key just read, waiting for its value.
  let pendingKey: string | null = null
  let best: (TextPosition & {depth: number}) | undefined

  let line = 1
  let column = 1
  const step = (ch: string) => {
    if (ch === '\n') {
      line++
      column = 1
    } else {
      column++
    }
  }

  /** How deep `key` matches keyPath, given the containers it's in; 0 if not. */
  const matchDepth = (key: string): number => {
    // containers[0] is the root, which has no key.
    const depth = containers.length - 1
    if (depth < 0 || depth >= keyPath.length) return 0
    for (let d = 1; d <= depth; d++) {
      if (containers[d].key !== keyPath[d - 1]) return 0
    }
    return key === keyPath[depth] ? depth + 1 : 0
  }

  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '"') {
      const start = {line, column}
      let value = ''
      step(ch)
      i++
      while (i < text.length && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < text.length) {
          const next = text[i + 1]
          value +=
            next === 'n'
              ? '\n'
              : next === 't'
                ? '\t'
                : next === 'r'
                  ? '\r'
                  : next === 'u'
                    ? String.fromCharCode(
                        parseInt(text.slice(i + 2, i + 6), 16),
                      )
                    : next
          const len = next === 'u' ? 6 : 2
          for (let k = 0; k < len; k++) step(text[i + k])
          i += len
        } else {
          value += text[i]
          step(text[i])
          i++
        }
      }
      step('"')
      i++

      let j = i
      while (j < text.length && /\s/.test(text[j])) j++
      const inObject = containers[containers.length - 1]?.kind === 'object'
      if (inObject && text[j] === ':') {
        pendingKey = value
        const depth = matchDepth(value)
        if (depth > 0 && (!best || depth > best.depth)) {
          best = {...start, depth}
          if (depth === keyPath.length) return best
        }
      } else {
        pendingKey = null
      }
      continue
    }

    if (ch === '{' || ch === '[') {
      containers.push({kind: ch === '{' ? 'object' : 'array', key: pendingKey})
      pendingKey = null
    } else if (ch === '}' || ch === ']') {
      containers.pop()
      pendingKey = null
    } else if (ch === ',') {
      pendingKey = null
    }
    step(ch)
    i++
  }
  return best
}
