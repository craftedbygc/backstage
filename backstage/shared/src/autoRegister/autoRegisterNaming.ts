/** Longest generated name: an outline path component may hold 64 characters, and repeats add a suffix. */
const MAX_NAME_LENGTH = 56
const MAX_PROPS_IN_NAME = 3

type ElementLike = {
  nodeType?: number
  id?: string
  tagName?: string
  classList?: {length: number; item(index: number): string | null}
}

function isElementLike(value: unknown): value is ElementLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as ElementLike).nodeType === 1
  )
}

/** `#id`, else `.firstClass`, else the tag name. */
function labelTarget(target: unknown): string | undefined {
  if (isElementLike(target)) {
    if (target.id) return `#${target.id}`
    const firstClass = target.classList?.item(0)
    if (firstClass) return `.${firstClass}`
    return (target.tagName ?? 'element').toLowerCase()
  }
  if (typeof target === 'string') return target
  if (typeof target === 'function') return undefined
  if (typeof target === 'object' && target !== null) return 'object'
  return undefined
}

/**
 * Reads the targets as `.box`, or `.box +2` when more distinct labels follow.
 * Returns an empty string when there is nothing readable.
 */
export function describeTargetsForName(targets: readonly unknown[]): string {
  const labels: string[] = []
  for (const target of targets) {
    const label = labelTarget(target)
    if (label && !labels.includes(label)) labels.push(label)
  }
  if (labels.length === 0) return ''
  return labels.length === 1 ? labels[0]! : `${labels[0]} +${labels.length - 1}`
}

/** Anime.js reports `x`, `y` and `z` under their long names. */
const PROP_ALIASES: Record<string, string> = {
  translateX: 'x',
  translateY: 'y',
  translateZ: 'z',
}

/** Reads animated properties as `x, rotate`, or `x, y, opacity +2`. */
export function describePropsForName(props: readonly string[]): string {
  const unique = [...new Set(props.map((p) => PROP_ALIASES[p] ?? p))]
  if (unique.length === 0) return ''
  const shown = unique.slice(0, MAX_PROPS_IN_NAME).join(', ')
  return unique.length > MAX_PROPS_IN_NAME
    ? `${shown} +${unique.length - MAX_PROPS_IN_NAME}`
    : shown
}

/**
 * The name an automatically registered animation gets before repeats are
 * numbered: its own `id` when it has one, otherwise `<targets> <props>`.
 * Only reads values the app wrote, so it is the same on every load.
 */
export function buildAutoBaseName(input: {
  id?: string
  targets: readonly unknown[]
  props: readonly string[]
  isTimeline: boolean
}): string {
  const author = input.id?.trim()
  let name: string
  if (author) {
    name = author
  } else {
    const targets = describeTargetsForName(input.targets)
    if (input.isTimeline) {
      name = targets ? `${targets} timeline` : 'timeline'
    } else {
      const props = describePropsForName(input.props)
      name = [targets, props].filter(Boolean).join(' ') || 'animation'
    }
  }
  // A slash would split the name into outline levels.
  name = name.replace(/\s*\/\s*/g, '-').replace(/\s+/g, ' ')
  return name.length > MAX_NAME_LENGTH
    ? name.slice(0, MAX_NAME_LENGTH).trimEnd()
    : name
}

const usedSuffixes = new Map<string, Map<string, Set<number>>>()

/**
 * Hands out `name`, `name 2`, `name 3` … in the order of the calls, per scope
 * (one sheet and namespace). `release()` frees the slot, so an animation that is
 * recreated after a revert gets its old name back.
 */
export function allocateAutoName(
  scope: string,
  base: string,
): {name: string; release: () => void} {
  let byBase = usedSuffixes.get(scope)
  if (!byBase) usedSuffixes.set(scope, (byBase = new Map()))
  let taken = byBase.get(base)
  if (!taken) byBase.set(base, (taken = new Set()))
  let n = 1
  while (taken.has(n)) n++
  taken.add(n)
  const slot = taken
  let released = false
  return {
    name: n === 1 ? base : `${base} ${n}`,
    release() {
      if (released) return
      released = true
      slot.delete(n)
    },
  }
}

/** For tests only. */
export function resetAutoNamesForTests(): void {
  usedSuffixes.clear()
}
