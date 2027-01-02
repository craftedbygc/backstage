/**
 * Lets visitors of a page change props, with controls you make yourself and
 * without Studio. An entry point of its own that imports neither core nor
 * core-lite, so it works with both.
 *
 * @packageDocumentation
 */

import type {PointerType} from '@unseenco/backstage/dataverse'
import {
  getPointerParts,
  isPointer,
  prism,
  val,
} from '@unseenco/backstage/dataverse'
import type {
  PropTypeConfig,
  PropTypeConfig_AllSimples,
} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import type {
  Gradient,
  GradientInput,
} from '@unseenco/backstage-shared/gradients/gradient'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {
  parseHexKeepingAlpha,
  rgba2hex,
} from '@unseenco/backstage-shared/utils/color'
import type {Rgba} from '@unseenco/backstage-shared/utils/color'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import type {
  $IntentionalAny,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import deepEqual from 'fast-deep-equal'

/** What a control needs to know about a prop. Plain data. */
export type PropDescription = {
  /** Key of the prop, such as `'size'`, or `'x'` for `position.x`. */
  name: string
  /** Keys from the object down to the prop, such as `['position', 'x']`. */
  path: string[]
  /** The prop's `label` option, or else its name. */
  label: string
  /**
   * What the prop is nested in: the label or name of its compound, or the
   * heading of its prop group. Several levels are joined with ` / `.
   */
  group?: string
  /** Key of the object that has the prop. */
  object: string
  /** Id of the sheet that the object is on. */
  sheet: string
  /** Type of value, and so the kind of control to show. */
  type:
    | 'number'
    | 'rgba'
    | 'gradient'
    | 'boolean'
    | 'string'
    | 'stringLiteral'
    | 'image'
    | 'file'
    | 'path'
    | 'custom'
  /** Name given to `types.custom()`, if the prop was made with it. */
  custom?: string
  /** Value the prop has in code. The saved state can set another. */
  default: unknown
  /** Lowest and highest value. Only numbers that have a range. */
  range?: [min: number, max: number]
  /** A good step for a slider or the arrow keys. Only numbers. */
  step?: number
  /** Decimals to show. Only numbers. */
  precision?: number
  /** `'degrees'`: the value is in radians, to show in degrees. Only numbers. */
  display?: 'degrees'
  /** What to choose from. Only props of type `stringLiteral`. */
  options?: Array<{value: string; label: string}>
  /** Whether the options suit a menu or a row of buttons. Only `stringLiteral`. */
  as?: 'menu' | 'switch'
  /** Whether keyframes or an animation clip play the prop. */
  isSequenced: boolean
  /** Whether the saved state sets a value for the prop. */
  isOverridden: boolean
}

/** A prop of {@link Controls}: its description, its value and how to change it. */
export type ControlField = PropDescription & {
  /** The value the page shows now, whoever set it. */
  readonly value: $IntentionalAny
  /**
   * Whether the visitor has changed the prop, so that there's something to
   * reset. Setting it to the value the page has without them counts as a reset,
   * unless keyframes play the prop.
   */
  readonly isSet: boolean
  /**
   * Sets the prop for this visitor, until `reset()`. It wins over the saved
   * value and over keyframes.
   *
   * Takes the text of an `<input>` too: `'1.5'` for a number, and `'#ff8800'`
   * for a colour, which keeps its alpha. A number outside `range` is moved into
   * it. The colours of a gradient can be hex strings.
   *
   * @returns `false` if the prop can't have this value. It then stays as it was.
   */
  set(value: unknown): boolean
  /** Puts back the value the page would have without the visitor. */
  reset(): void
  /**
   * Calls `fn` with the value now, and each time it or `isSet` changes, until
   * the object is removed from its sheet.
   *
   * @returns A function that stops it.
   */
  onChange(fn: (value: $IntentionalAny) => void): VoidFn
}

/**
 * The values a visitor has set, by sheet, object and prop:
 * `{Hero: {Orb: {size: 1.4}}}`. Colours are hex strings.
 */
export type ControlValues = {
  [sheet: string]: {[object: string]: {[prop: string]: unknown}}
}

type PartialValue<T> = T extends Rgba
  ? T | string
  : T extends Gradient
    ? GradientInput
    : T extends object
      ? {[K in keyof T]?: PartialValue<T[K]>}
      : T

/** What {@link controls} returns. */
export type Controls = {
  /** The props, in the order they were given. A prop with others in it is one field for each of those. */
  readonly fields: ControlField[]
  /**
   * Sets a prop for this visitor. For a prop with others in it, give the ones to
   * set.
   *
   * @example
   * ```ts
   * panel.set(orb.props.size, 1.4)
   * panel.set(orb.props.position, {x: 10})
   * ```
   */
  set<T>(prop: PointerType<T>, value: PartialValue<T>): void
  /** Puts back what the page would have without the visitor: one prop, or all of them. */
  reset(prop?: PointerType<$IntentionalAny>): void
  /** What the visitor has set, to keep in `localStorage` or the URL. */
  toJSON(): ControlValues
  /**
   * Puts back what `toJSON()` gave, as an object or as JSON text, and resets the
   * other props. Safe with text from a URL: anything that isn't a value one of
   * these props can have is left out.
   */
  load(values: unknown): void
  /**
   * Calls `fn` with {@link Controls.toJSON} now, and each time the visitor's
   * values change, until all the objects are removed from their sheets.
   *
   * @returns A function that stops it.
   */
  onChange(fn: (values: ControlValues) => void): VoidFn
}

type Leaf = {
  object: SheetObject
  path: string[]
  groups: string[]
  config: PropTypeConfig_AllSimples
}

const DEFAULT_PRECISION = 3

/**
 * Describes props, for making controls of your own: type, label, range, options
 * and default. Give it one prop, or `object.props` for all of an object's.
 *
 * It says how things are now. For values that stay up to date, and to change
 * them, use {@link controls}.
 *
 * @example
 * ```ts
 * import {describeProps} from '@unseenco/backstage/controls'
 *
 * describeProps(orb.props)
 * // [{label: 'size', type: 'number', range: [0, 2], step: 0.01, …}, …]
 * ```
 */
export function describeProps(
  prop: PointerType<$IntentionalAny>,
): PropDescription[] {
  return listLeaves(prop, 'describeProps(prop)').map(describe)
}

/**
 * Lets a visitor change these props, with controls you make yourself. No
 * Studio needed.
 *
 * Their values go on top of the saved ones and of keyframes, on this page only.
 * They are never written to the project's state. Props that aren't listed can't
 * be changed.
 *
 * @example
 * ```ts
 * import {controls} from '@unseenco/backstage/controls'
 *
 * const panel = controls([orb.props.color, orb.props.size])
 *
 * for (const field of panel.fields) {
 *   const input = document.querySelector(`input[name=${field.name}]`)
 *   input.oninput = () => field.set(input.value)
 *   field.onChange((value) => (input.value = value))
 * }
 * ```
 *
 * See https://backstage.unseen.co/docs/guide/build/visitor-controls
 */
export function controls(
  props: ReadonlyArray<PointerType<$IntentionalAny>>,
): Controls {
  const leaves = uniqueLeaves(
    props.flatMap((prop, i) =>
      listLeaves(prop, `controls(props): props[${i}]`),
    ),
  )
  const fields = leaves.map(createField)
  const objects = [...new Set(leaves.map(({object}) => object))]

  /** The fields that `prop` is or has in it, and where they are in it. */
  const fieldsOf = (prop: PointerType<$IntentionalAny>, call: string) => {
    const {object, path} = resolve(prop, call)
    const found = leaves.flatMap((leaf, i) =>
      leaf.object === object && startsWith(leaf.path, path)
        ? [{field: fields[i], rest: leaf.path.slice(path.length)}]
        : [],
    )
    if (found.length === 0) {
      throw new Error(
        `${call}: "${path.join('.')}" of "${object.address.objectKey}" isn't one of the props given to controls().`,
      )
    }
    return found
  }

  const toJSON = (): ControlValues => {
    const json: ControlValues = {}
    for (const {object, path, config} of leaves) {
      const value = getDeep(val(object.visitorValuesP), path)
      if (value === undefined) continue
      const sheet = (json[sheetKeyOf(object)] ??= {})
      let parent: {[key: string]: unknown} = (sheet[
        object.address.objectKey
      ] ??= {})
      for (const key of path.slice(0, -1)) {
        parent = (parent[key] ??= {}) as typeof parent
      }
      // With the alpha, since a hex colour without one keeps the prop's own.
      parent[path[path.length - 1]] = toHex(config.type, value)
    }
    return json
  }

  return {
    fields,
    set(prop, value) {
      for (const {field, rest} of fieldsOf(prop, 'panel.set(prop, value)')) {
        const part = getDeep(value as $IntentionalAny, rest)
        if (part !== undefined) field.set(part)
      }
    },
    reset(prop) {
      const some = prop
        ? fieldsOf(prop, 'panel.reset(prop)').map(({field}) => field)
        : fields
      for (const field of some) field.reset()
    },
    toJSON,
    load(values) {
      const json = typeof values === 'string' ? parseJson(values) : values
      leaves.forEach(({object, path}, i) => {
        const value = getDeep(json as $IntentionalAny, [
          sheetKeyOf(object),
          object.address.objectKey,
          ...path,
        ])
        if (value === undefined || !fields[i].set(value)) fields[i].reset()
      })
    },
    onChange(fn) {
      if (objects.length === 0) {
        fn({})
        return () => {}
      }
      let left = objects.length
      let stop: VoidFn | undefined
      const cancels = objects.map((object) =>
        object.onDetach(() => {
          if (--left === 0) stop?.()
        }),
      )
      stop = objects[0].onPrismChange(prism(toJSON), fn)
      // `fn` was called just now, and may have removed them
      if (left === 0) stop()
      return () => {
        for (const cancel of cancels) cancel()
        stop!()
      }
    },
  }
}

/** A value of a prop, with hex strings for the colours in it. */
function toHex(type: PropDescription['type'], value: unknown): unknown {
  if (type === 'rgba') return rgba2hex(value as Rgba)
  if (type !== 'gradient') return value
  return (value as Gradient).map(({color, at}) => ({
    color: rgba2hex(color),
    at,
  }))
}

function createField(leaf: Leaf): ControlField {
  const {object, path, config} = leaf
  const pointer = pointerDeep(object.propsP as $IntentionalAny, path)
  const ownValue = () => getDeep(val(object.visitorValuesP), path)
  const field = {
    ...describe(leaf),
    get isSequenced() {
      return object.isPropSequenced(path)
    },
    get isOverridden() {
      return object.isPropOverridden(path)
    },
    get value() {
      return val(pointer)
    },
    get isSet() {
      return ownValue() !== undefined
    },
    set(value: unknown) {
      const parsed = fromInput(value, config, () => field.value)
      if (!object.setVisitorValue(path, parsed)) return false
      // Back where it was: nothing left to reset, save or share.
      if (
        !object.isPropSequenced(path) &&
        looksTheSame(ownValue(), object.getValueWithoutVisitor(path), field)
      ) {
        object.unsetVisitorValue(path)
      }
      return true
    },
    reset: () => object.unsetVisitorValue(path),
    onChange: (fn: (value: unknown) => void) =>
      object.listeners.add(() =>
        object.onPrismChange(
          prism(() => {
            const value = val(pointer)
            const isSet = field.isSet
            return prism.memo('state', () => ({value}), [value, isSet])
          }),
          (state) => fn(state.value),
        ),
      ),
  }
  return field
}

/** Turns the text of an `<input>` into a value of the prop. */
function fromInput(
  value: unknown,
  config: PropTypeConfig_AllSimples,
  current: () => unknown,
): unknown {
  if (typeof value !== 'string') return value
  if (config.type === 'number') {
    return value.trim() === '' ? undefined : Number(value)
  }
  if (config.type === 'rgba') {
    // `<input type="color">` has no alpha.
    return parseHexKeepingAlpha(value, (current() as Rgba).a)
  }
  return value
}

/**
 * Whether a control shows the two values the same. An `<input>` rounds what
 * it's given, so a visitor can't always put back the exact one: a slider with
 * steps of 0.1 shows 0.55 as 0.6.
 */
function looksTheSame(
  value: unknown,
  original: unknown,
  {type, range, step, precision}: PropDescription,
): boolean {
  if (type === 'rgba') {
    return rgba2hex(value as Rgba) === rgba2hex(original as Rgba)
  }
  if (type !== 'number') return deepEqual(value, original)
  const min = range?.[0] ?? 0
  const exact = original as number
  return [
    exact,
    Number(exact.toFixed(precision)),
    min + Math.round((exact - min) / step!) * step!,
  ].some((shown) => Math.abs(shown - (value as number)) < 1e-9)
}

function describe({object, path, groups, config}: Leaf): PropDescription {
  const name = path[path.length - 1]
  return {
    name,
    path,
    label: config.label ?? name,
    ...(groups.length > 0 && {group: groups.join(' / ')}),
    object: object.address.objectKey,
    sheet: object.address.sheetId,
    type: config.type,
    ...(config.custom && {custom: config.custom.name}),
    default: config.default,
    ...(config.type === 'number' && describeNumber(config)),
    ...(config.type === 'stringLiteral' && {
      options: Object.entries(
        config.valuesAndLabels as Record<string, string>,
      ).map(([value, label]) => ({value, label})),
      as: config.as,
    }),
    isSequenced: object.isPropSequenced(path),
    isOverridden: object.isPropOverridden(path),
  }
}

function describeNumber({
  range,
  nudgeMultiplier,
  precision = DEFAULT_PRECISION,
  display,
}: Extract<PropTypeConfig, {type: 'number'}>) {
  const smallest = 10 ** -precision
  return {
    ...(range && {range}),
    step:
      nudgeMultiplier ??
      (display === 'degrees' ? (smallest * Math.PI) / 180 : smallest),
    precision,
    ...(display && {display}),
  }
}

/**
 * The object and path that a pointer is for. The root of a prop pointer is the
 * internal object itself, which is why this needs nothing from core.
 */
function resolve(prop: PointerType<$IntentionalAny>, call: string) {
  const parts = isPointer(prop) ? getPointerParts(prop) : undefined
  const object = parts?.root as SheetObject | undefined
  if (!parts || object?.type !== 'Backstage_SheetObject') {
    throw new Error(
      `${call} must be a prop of an object, such as \`orb.props.size\`, or \`orb.props\` for all of them.`,
    )
  }
  const path = parts.path.map(String)
  if (!getPropConfigByPath(object.template.staticConfig, path)) {
    throw new Error(
      `${call}: "${object.address.objectKey}" has no prop "${path.join('.')}".`,
    )
  }
  return {object, path}
}

function listLeaves(prop: PointerType<$IntentionalAny>, call: string): Leaf[] {
  const {object, path} = resolve(prop, call)
  const leaves: Leaf[] = []

  // From the top, so that a prop has the same `group` however it's asked for.
  const visit = (config: PropTypeConfig, at: string[], groups: string[]) => {
    if (config.type === 'enum') return
    if (config.type !== 'compound') {
      if (startsWith(at, path)) leaves.push({object, path: at, groups, config})
      return
    }
    const keys = Object.keys(config.props)
    const headings = (config.groups ?? []).map(({label, props}) => ({
      label: [label],
      props,
    }))
    const grouped = new Set(headings.flatMap((heading) => heading.props))
    // The order Studio shows them in.
    const ungrouped = keys.filter((key) => !grouped.has(key))
    for (const {label, props} of [{label: [], props: ungrouped}, ...headings]) {
      for (const key of props) {
        const child = config.props[key] as PropTypeConfig
        visit(
          child,
          [...at, key],
          [
            ...groups,
            ...label,
            ...(child.type === 'compound' ? [child.label ?? key] : []),
          ],
        )
      }
    }
  }
  visit(object.template.staticConfig, [], [])
  return leaves
}

/** Drops props that were given twice, such as by `orb.props` and `orb.props.size`. */
function uniqueLeaves(leaves: Leaf[]): Leaf[] {
  const seen = new Map<SheetObject, Set<string>>()
  return leaves.filter(({object, path}) => {
    const paths = seen.get(object) ?? new Set()
    seen.set(object, paths)
    const key = JSON.stringify(path)
    return !paths.has(key) && paths.add(key)
  })
}

/** The sheet's id, with the instance if it isn't the default one. */
const sheetKeyOf = ({address}: SheetObject): string =>
  (address.sheetInstanceId as string) === 'default'
    ? address.sheetId
    : `${address.sheetId}@${address.sheetInstanceId}`

const startsWith = (path: PathToProp, start: PathToProp) =>
  start.every((key, i) => path[i] === key)

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
