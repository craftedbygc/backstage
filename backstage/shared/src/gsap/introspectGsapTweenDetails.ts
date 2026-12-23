import {labelDomElementForHighlight} from './domElementHighlightTarget'
import type {AnimationLibraryAdapter} from '@unseenco/backstage-shared/animationLibraries/types'

export type GsapVarDisplayRow = {
  key: string
  displayValue: string
}

export type GsapTargetDescriptor =
  | {kind: 'element'; element: Element; label: string}
  | {kind: 'object'; value: unknown; label: string}

export type GsapTweenDetailsBlock = {
  name: string
  targets: GsapTargetDescriptor[]
  vars: GsapVarDisplayRow[]
}

const TWEEN_VARS_SKIP_KEYS = new Set([
  'scrollTrigger',
  'animation',
  'onComplete',
  'onStart',
  'onUpdate',
  'onRepeat',
  'onReverseComplete',
  'callbackScope',
  'runBackwards',
  'startAt',
  'repeatRefresh',
])

function formatGsapVarDisplayValue(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (typeof value === 'function') return '[Function]'
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (typeof value === 'object') {
    try {
      const json = JSON.stringify(value)
      if (json.length > 120) {
        return `${json.slice(0, 117)}…`
      }
      return json
    } catch {
      return '[Object]'
    }
  }
  return String(value)
}

function labelForObject(value: unknown): string {
  if (value && typeof value === 'object') {
    const id = (value as {vars?: {id?: string}}).vars?.id
    if (typeof id === 'string' && id.length > 0) {
      return id
    }
    const name = (value as {constructor?: {name?: string}}).constructor?.name
    if (typeof name === 'string' && name.length > 0 && name !== 'Object') {
      return name
    }
  }
  return 'Object'
}

function readGsapVarsObject(
  vars: Record<string, unknown>,
  skipKeys: Set<string>,
): GsapVarDisplayRow[] {
  const rows: GsapVarDisplayRow[] = []
  for (const key of Object.keys(vars).sort()) {
    if (skipKeys.has(key)) continue
    rows.push({
      key,
      displayValue: formatGsapVarDisplayValue(vars[key]),
    })
  }
  return rows
}

/** Describes raw animation targets (DOM elements or plain objects) for the details panel. */
export function describeTargets(raw: unknown[]): GsapTargetDescriptor[] {
  return raw.map((item) => {
    if (typeof Element !== 'undefined' && item instanceof Element) {
      return {
        kind: 'element' as const,
        element: item,
        label: labelDomElementForHighlight(item),
      }
    }
    return {
      kind: 'object' as const,
      value: item,
      label: labelForObject(item),
    }
  })
}

/** Sorted read-only rows from tween `vars`. */
export function readGsapTweenVars(animation: unknown): GsapVarDisplayRow[] {
  const vars = (animation as {vars?: Record<string, unknown>}).vars
  if (!vars || typeof vars !== 'object') {
    return []
  }
  return readGsapVarsObject(vars, TWEEN_VARS_SKIP_KEYS)
}

/** Nested timelines deeper than this only list their targets and own settings. */
const MAX_NESTED_LEVELS = 3
/** Sections shown for the children of nested timelines, all together. */
const MAX_NESTED_BLOCKS = 60

/**
 * One section per child. A nested timeline is followed by its own children, whose
 * names start with the timeline's: `Intro / Tween 1`.
 */
function describeTimelineChildren(
  adapter: AnimationLibraryAdapter,
  timeline: unknown,
  parent?: {name: string; level: number; budget: {left: number}},
): GsapTweenDetailsBlock[] {
  const budget = parent?.budget ?? {left: MAX_NESTED_BLOCKS}
  const level = parent?.level ?? 0
  const blocks: GsapTweenDetailsBlock[] = []
  const children = adapter.readChildren(timeline)
  for (const child of parent ? children.slice(0, budget.left) : children) {
    if (parent) budget.left--
    const name = parent ? `${parent.name} / ${child.label}` : child.label
    const block: GsapTweenDetailsBlock = {
      name,
      targets: describeTargets(adapter.readTargets(child.animation)),
      vars: adapter.describe(child.animation),
    }
    blocks.push(block)
    if (adapter.kindOf(child.animation) !== 'timeline') continue

    const count = adapter.readChildren(child.animation).length
    const shown = level < MAX_NESTED_LEVELS ? Math.min(count, budget.left) : 0
    if (shown < count) {
      block.vars = [
        ...block.vars,
        {
          key: 'children',
          displayValue:
            shown > 0 ? `${count} (first ${shown} shown)` : `${count}`,
        },
      ]
    }
    if (shown > 0) {
      blocks.push(
        ...describeTimelineChildren(adapter, child.animation, {
          name,
          level: level + 1,
          budget,
        }),
      )
    }
  }
  return blocks
}

export function introspectGsapAnimationDetails(
  adapter: AnimationLibraryAdapter,
  animation: unknown,
  options?: {registrationLabel?: string},
): {kind: 'tween' | 'timeline'; blocks: GsapTweenDetailsBlock[]} {
  if (adapter.kindOf(animation) === 'timeline') {
    return {
      kind: 'timeline',
      blocks: describeTimelineChildren(adapter, animation),
    }
  }

  return {
    kind: 'tween',
    blocks: [
      {
        name:
          options?.registrationLabel ||
          adapter.readId(animation) ||
          `${adapter.displayName} animation`,
        targets: describeTargets(adapter.readTargets(animation)),
        vars: adapter.describe(animation),
      },
    ],
  }
}

const OBJECT_PREVIEW_SKIP_KEYS = new Set(['_gsap'])

/** Top-level enumerable keys on a non-DOM target (depth 1). */
export function readGsapObjectPreviewEntries(
  value: unknown,
  maxEntries = 12,
): {key: string; displayValue: string}[] {
  if (!value || typeof value !== 'object') {
    return []
  }
  const entries: {key: string; displayValue: string}[] = []
  for (const key of Object.keys(value as object).sort()) {
    if (OBJECT_PREVIEW_SKIP_KEYS.has(key)) continue
    if (entries.length >= maxEntries) break
    entries.push({
      key,
      displayValue: formatGsapVarDisplayValue(
        (value as Record<string, unknown>)[key],
      ),
    })
  }
  return entries
}
