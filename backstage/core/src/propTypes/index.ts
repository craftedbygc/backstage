import type {
  $FixMe,
  $IntentionalAny,
} from '@unseenco/backstage-shared/utils/types'
import userReadableTypeOfValue from '@unseenco/backstage-shared/utils/userReadableTypeOfValue'
import type {Rgba} from '@unseenco/backstage-shared/utils/color'
import {
  decorateRgba,
  interpolateRgba,
  sanitizeRgba,
} from '@unseenco/backstage-shared/utils/color'
import {clamp} from 'lodash-es'
import mapValues from '@unseenco/backstage-shared/utils/mapValues'
import {isBackstageLiteMode} from '@unseenco/backstage/utils/isBackstageLiteMode'
import type {
  UnknownShorthandCompoundProps,
  UnknownValidCompoundProps,
  ShorthandCompoundPropsToLonghandCompoundProps,
} from './internals'
import {
  isLonghandPropType,
  propTypeSymbol,
  sanitizeCompoundProps,
} from './internals'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {Asset, File} from '@unseenco/backstage-shared/utils/assets'
import {markWholeValue} from '@unseenco/backstage-shared/utils/wholeValues'
import {
  interpolateGradient,
  toGradient,
} from '@unseenco/backstage-shared/gradients/gradient'
import type {
  Gradient,
  GradientInput,
} from '@unseenco/backstage-shared/gradients/gradient'
import {toPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {
  PathInput,
  PathValue,
} from '@unseenco/backstage-shared/paths/pathValue'

// Notes on naming:
// As of now, prop types are either `simple` or `composite`.
// The compound type is a composite type. So is the upcoming enum type.
// Composite types are not directly sequenceable yet. Their simple sub/descendent props are.

/**
 * Prop type factory functions (exported from `@unseenco/backstage` as the `types` namespace).
 *
 * Use with {@link ISheet.object}, e.g. `types.number(0)` or `types.rgba()`.
 */

/**
 * Validates the common options given to all prop types, such as `opts.label`
 *
 * @param fnCallSignature - See references for examples
 * @param opts - The common options of all prop types
 * @returns void - will throw if options are invalid
 */
const validateCommonOpts = (fnCallSignature: string, opts?: CommonOpts) => {
  if (process.env.NODE_ENV !== 'production') {
    if (opts === undefined) return
    if (typeof opts !== 'object' || opts === null) {
      throw new Error(
        `opts in ${fnCallSignature} must either be undefined or an object.`,
      )
    }
    if (Object.prototype.hasOwnProperty.call(opts, 'label')) {
      const {label} = opts
      if (typeof label !== 'string') {
        throw new Error(
          `opts.label in ${fnCallSignature} should be a string. ${userReadableTypeOfValue(
            label,
          )} given.`,
        )
      }
      if (label.trim().length !== label.length) {
        throw new Error(
          `opts.label in ${fnCallSignature} should not start/end with whitespace. "${label}" given.`,
        )
      }
      if (label.length === 0) {
        throw new Error(
          `opts.label in ${fnCallSignature} should not be an empty string. If you wish to have no label, remove opts.label from opts.`,
        )
      }
    }
  }
}

const validateCompoundGroups = (props: object, groups?: PropGroup[]) => {
  if (process.env.NODE_ENV === 'production' || groups === undefined) return
  if (!Array.isArray(groups)) {
    throw new Error(
      `opts.groups in t.compound(props, opts) must be an array of {label, props}. ${userReadableTypeOfValue(
        groups,
      )} given.`,
    )
  }
  const grouped = new Set<string>()
  for (const group of groups) {
    if (typeof group?.label !== 'string' || !Array.isArray(group.props)) {
      throw new Error(
        `Every group in opts.groups in t.compound(props, opts) must have a label (string) and props (an array of prop names).`,
      )
    }
    for (const key of group.props) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) {
        throw new Error(
          `opts.groups in t.compound(props, opts): group "${group.label}" lists "${key}", which is not a prop of this compound.`,
        )
      }
      if (grouped.has(key)) {
        throw new Error(
          `opts.groups in t.compound(props, opts): "${key}" is in more than one group.`,
        )
      }
      grouped.add(key)
    }
  }
}

/**
 * Low-level compound constructor that takes already-sanitized (longhand) props.
 * Prefer {@link compound} (`types.compound`), which accepts shorthand values like `{x: 0}`.
 */
export function compoundFromSanitizedProps<
  Props extends UnknownValidCompoundProps,
>(
  sanitizedProps: Props,
  opts: CompoundOpts = {},
): PropTypeConfig_Compound<Props> {
  validateCommonOpts('t.compound(props, opts)', opts)
  validateCompoundGroups(sanitizedProps, opts.groups)
  const deserializationCache = new WeakMap<{}, unknown>()
  const config: PropTypeConfig_Compound<Props> = {
    type: 'compound',
    props: sanitizedProps as $IntentionalAny,
    valueType: null as $IntentionalAny,
    [propTypeSymbol]: 'BackstagePropType',
    label: opts.label,
    ...(opts.groups && {groups: opts.groups}),
    default: mapValues(sanitizedProps, (p) => p.default) as $IntentionalAny,
    deserializeAndSanitize: (json: unknown) => {
      if (typeof json !== 'object' || !json) return undefined
      if (deserializationCache.has(json)) {
        return deserializationCache.get(json)
      }

      // TODO we should probably also check here whether `json` is a pure object rather
      // than an instance of a class, just to avoid the possible edge cases of handling
      // class instances.

      const deserialized: $FixMe = {}
      let atLeastOnePropWasDeserialized = false
      for (const [key, propConfig] of Object.entries(sanitizedProps)) {
        if (Object.prototype.hasOwnProperty.call(json, key)) {
          const deserializedSub = propConfig.deserializeAndSanitize(
            (json as $IntentionalAny)[key] as unknown,
          )
          if (deserializedSub != null) {
            atLeastOnePropWasDeserialized = true
            deserialized[key] = deserializedSub
          }
        }
      }
      deserializationCache.set(json, deserialized)
      if (atLeastOnePropWasDeserialized) {
        return deserialized
      }
    },
  }
  return config
}

/**
 * A compound prop type (a nested object of props). Plain object literals passed to
 * `sheet.object()` are wrapped in this automatically; use it explicitly to add a Studio label.
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * // shorthand (equivalent to types.compound):
 * sheet.object('obj', {position: {x: 0, y: 0}})
 *
 * // explicit, with a custom Studio label:
 * sheet.object('obj', {
 *   position: types.compound({x: 0, y: 0}, {label: 'Position'}),
 * })
 *
 * // headings in the Details panel; values and prop paths don't change:
 * types.compound(
 *   {color: types.rgba(), roughness: 0.5, coat: 0, coatRoughness: 0},
 *   {groups: [{label: 'Coat', props: ['coat', 'coatRoughness'], collapsed: true}]},
 * )
 * ```
 *
 * @param props - Child props: plain values (shorthand) or prop type configs; may be nested.
 * @param opts - Options: `label` for Studio, `groups` to show props under collapsible headings.
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#common-types
 */
export const compound = <Props extends UnknownShorthandCompoundProps>(
  props: Props,
  opts: CompoundOpts = {},
): PropTypeConfig_Compound<
  ShorthandCompoundPropsToLonghandCompoundProps<Props>
> => {
  const sanitizedProps = sanitizeCompoundProps(props)
  return compoundFromSanitizedProps(
    sanitizedProps,
    opts,
  ) as PropTypeConfig_Compound<
    ShorthandCompoundPropsToLonghandCompoundProps<Props>
  >
}

/**
 * Turns an interpolator of ids into one of assets. The same `interpolateId`
 * always gives the same function, so that configs can be compared.
 */
const assetInterpolatorOf = <Value extends File | Asset>(
  type: Value['type'],
) => {
  const cache = new WeakMap<Interpolator<Asset['id']>, Interpolator<Value>>()
  return (
    interpolateId: Interpolator<Asset['id']> = leftInterpolate,
  ): Interpolator<Value> => {
    let interpolate = cache.get(interpolateId)
    if (!interpolate) {
      interpolate = (left, right, progression) =>
        ({
          type,
          id: interpolateId(left.id, right.id, progression),
        }) as Value
      cache.set(interpolateId, interpolate)
    }
    return interpolate
  }
}

const interpolateFile = assetInterpolatorOf<File>('file')
const interpolateImage = assetInterpolatorOf<Asset>('image')

/**
 * A file prop type: a reference to an uploaded project file by id (for example a `.glb` model).
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * const obj = sheet.object('key', {
 *   model: types.file('My file.glb', {label: 'Model', accept: ['.glb']}),
 * })
 * ```
 *
 * @param defaultValue - Default file id (the file's name in the project assets).
 * @param opts - Options: `label` for Studio, `accept` to limit what can be picked, custom `interpolate`.
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#common-types
 */
export const file = (
  // The defaultValue parameter is a string for convenience, but it will be converted to an Asset object
  defaultValue: File['id'],
  opts: {
    label?: string
    interpolate?: Interpolator<File['id']>
    /**
     * The file extensions Studio lets people pick or drop, such as
     * `['.glb', '.gltf']`. Default: any file.
     */
    accept?: string[]
  } = {},
): PropTypeConfig_File => {
  if (process.env.NODE_ENV !== 'production') {
    validateCommonOpts('t.file(defaultValue, opts)', opts)
    const {accept} = opts
    if (
      accept !== undefined &&
      !(
        Array.isArray(accept) &&
        accept.every((ext) => typeof ext === 'string' && /^\.\w/.test(ext))
      )
    ) {
      throw new Error(
        `opts.accept in t.file(defaultValue, opts) must be an array of file extensions with their dot, such as ['.glb'].`,
      )
    }
  }

  return {
    type: 'file',
    default: {type: 'file', id: defaultValue},
    valueType: null as $IntentionalAny,
    [propTypeSymbol]: 'BackstagePropType',
    label: opts.label,
    ...(opts.accept && {accept: opts.accept}),
    interpolate: interpolateFile(opts.interpolate),
    deserializeAndSanitize: _ensureFile,
  }
}

const _ensureFile = (val: unknown): File | undefined => {
  if (!val) return undefined

  let valid = true

  if (
    typeof (val as $IntentionalAny).id !== 'string' &&
    ![null, undefined].includes((val as $IntentionalAny).id)
  ) {
    valid = false
  }

  if ((val as $IntentionalAny).type !== 'file') valid = false

  if (!valid) return undefined

  return val as File
}

/**
 * A path prop type: a line through points in space for a camera or another object
 * to move along, with when to be where on it, and where to look on the way. In
 * Studio, add it to an object's timeline as a clip.
 *
 * Its value can't be keyframed. Without the timeline, read it with `samplePath()`.
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * const fly = sheet.object('Fly through', {
 *   path: types.path({
 *     points: [
 *       [1, 1.7, 21],
 *       [0, 1.8, 11],
 *       {pos: [-6.5, 3.2, 4.5], at: 0.7, hold: 0.05},
 *     ],
 *     look: [{to: 'ahead'}, {after: 1, to: {type: 'object', key: 'Statue'}}],
 *   }),
 * })
 * ```
 *
 * @param defaultValue - The points, and optionally their times and the look.
 * @param opts - Options: `label` for Studio.
 *
 * See https://backstage.unseen.co/docs/guide/studio/camera-paths
 */
export const path = (
  defaultValue: PathInput,
  opts: {label?: string} = {},
): PropTypeConfig_Path => {
  if (process.env.NODE_ENV !== 'production') {
    validateCommonOpts('t.path(defaultValue, opts)', opts)
  }
  const value = toPathValue(defaultValue)
  if (!value) {
    throw new Error(
      `defaultValue in t.path(defaultValue) must have at least two points, such as {points: [[0, 1, 5], [0, 1, 0]]}.`,
    )
  }

  return {
    type: 'path',
    default: value,
    valueType: null as $IntentionalAny,
    [propTypeSymbol]: 'BackstagePropType',
    label: opts.label,
    interpolate: leftInterpolate,
    deserializeAndSanitize: toPathValue,
  }
}

/**
 * An image prop type: a reference to an uploaded project image by id.
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * const obj = sheet.object('key', {
 *   texture: types.image('My image.png', {label: 'Texture'}),
 * })
 * ```
 *
 * @param defaultValue - Default image id (the image's name in the project assets).
 * @param opts - Options: `label` for Studio, `persist` (default `true`), custom `interpolate`.
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#common-types
 */
export const image = (
  // The defaultValue parameter is a string for convenience, but it will be converted to an Asset object
  defaultValue: Asset['id'],
  opts: {
    label?: string
    interpolate?: Interpolator<Asset['id']>
    /**
     * When `false`, values edited in Studio are kept in memory for the
     * current session only and are not written to persisted project state.
     * Defaults to `true`.
     */
    persist?: boolean
  } = {},
): PropTypeConfig_Image => {
  if (process.env.NODE_ENV !== 'production') {
    validateCommonOpts('t.image(defaultValue, opts)', opts)
  }

  return {
    type: 'image',
    default: {type: 'image', id: defaultValue},
    valueType: null as $IntentionalAny,
    [propTypeSymbol]: 'BackstagePropType',
    label: opts.label,
    persist: opts.persist !== false,
    interpolate: interpolateImage(opts.interpolate),
    deserializeAndSanitize: _ensureImage,
  }
}

const _ensureImage = (val: unknown): Asset | undefined => {
  if (!val) return undefined

  let valid = true

  if (
    typeof (val as $IntentionalAny).id !== 'string' &&
    ![null, undefined].includes((val as $IntentionalAny).id)
  ) {
    valid = false
  }

  if ((val as $IntentionalAny).type !== 'image') valid = false

  if (!valid) return undefined

  return val as Asset
}

/**
 * A number prop type. Sequenceable (keyframeable) in Studio.
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * // shorthand:
 * const obj = sheet.object('key', {x: 0})
 *
 * // With options (equal to above)
 * const obj = sheet.object('key', {
 *   x: types.number(0)
 * })
 *
 * // With a range: Studio shows a slider, and values outside it are clamped
 * const x = types.number(0, {range: [0, 10]}) // limited to 0 and 10
 *
 * // With custom nudging
 * const x = types.number(0, {nudgeMultiplier: 0.1}) // nudging will happen in 0.1 increments
 *
 * // With custom precision (decimal places shown/stored in Studio)
 * const x = types.number(0, {precision: 2})
 *
 * // An angle in radians that Studio shows and edits in degrees
 * const angle = types.number(Math.PI / 2, {display: 'degrees'}) // shown as 90°
 *
 * // With custom nudging function
 * const x = types.number(0, {
 *   nudgeFn: ({
 *     // the mouse movement (in pixels)
 *     deltaX,
 *     // the movement as a fraction of the width of the number editor's input
 *     deltaFraction,
 *     // A multiplier that's usually 1, but might be another number if user wants to nudge slower/faster
 *     magnitude,
 *     // the configuration of the number, e.g. its range and nudgeMultiplier
 *     config,
 *   }) => deltaX * magnitude,
 * })
 * ```
 *
 * @param defaultValue - The default value (Must be a finite number)
 * @param opts - The options (See usage examples)
 * @returns A number prop config
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#common-types
 */
export const number = (
  defaultValue: number,
  opts: {
    nudgeFn?: PropTypeConfig_Number['nudgeFn']
    range?: PropTypeConfig_Number['range']
    nudgeMultiplier?: number
    precision?: number
    display?: PropTypeConfig_Number['display']
    label?: string
  } = {},
): PropTypeConfig_Number => {
  if (process.env.NODE_ENV !== 'production') {
    validateCommonOpts('t.number(defaultValue, opts)', opts)
    if (typeof defaultValue !== 'number' || !isFinite(defaultValue)) {
      throw new Error(
        `Argument defaultValue in t.number(defaultValue) must be a number. ${userReadableTypeOfValue(
          defaultValue,
        )} given.`,
      )
    }
    if (typeof opts === 'object' && opts !== null) {
      if (Object.prototype.hasOwnProperty.call(opts, 'range')) {
        if (!Array.isArray(opts.range)) {
          throw new Error(
            `opts.range in t.number(defaultValue, opts) must be a tuple of two numbers. ${userReadableTypeOfValue(
              opts.range,
            )} given.`,
          )
        }
        if (opts.range.length !== 2) {
          throw new Error(
            `opts.range in t.number(defaultValue, opts) must have two elements. ${opts.range.length} given.`,
          )
        }
        if (!opts.range.every((n) => typeof n === 'number' && !isNaN(n))) {
          throw new Error(
            `opts.range in t.number(defaultValue, opts) must be a tuple of two numbers.`,
          )
        }
        if (opts.range[0] >= opts.range[1]) {
          throw new Error(
            `opts.range[0] in t.number(defaultValue, opts) must be smaller than opts.range[1]. Given: ${JSON.stringify(
              opts.range,
            )}`,
          )
        }
      }
      if (Object.prototype.hasOwnProperty.call(opts, 'nudgeMultiplier')) {
        if (
          typeof opts.nudgeMultiplier !== 'number' ||
          !isFinite(opts.nudgeMultiplier)
        ) {
          throw new Error(
            `opts.nudgeMultiplier in t.number(defaultValue, opts) must be a finite number. ${userReadableTypeOfValue(
              opts.nudgeMultiplier,
            )} given.`,
          )
        }
      }
      if (Object.prototype.hasOwnProperty.call(opts, 'nudgeFn')) {
        if (typeof opts.nudgeFn !== 'function') {
          throw new Error(
            `opts.nudgeFn in t.number(defaultValue, opts) must be a function. ${userReadableTypeOfValue(
              opts.nudgeFn,
            )} given.`,
          )
        }
      }
      if (Object.prototype.hasOwnProperty.call(opts, 'precision')) {
        if (
          typeof opts.precision !== 'number' ||
          !isFinite(opts.precision) ||
          opts.precision < 0 ||
          Math.floor(opts.precision) !== opts.precision
        ) {
          throw new Error(
            `opts.precision in t.number(defaultValue, opts) must be a non-negative integer. ${userReadableTypeOfValue(
              opts.precision,
            )} given.`,
          )
        }
      }
      if (opts.display !== undefined && opts.display !== 'degrees') {
        throw new Error(
          `opts.display in t.number(defaultValue, opts) must be 'degrees' if given.`,
        )
      }
    }
  }

  return {
    type: 'number',
    valueType: 0,
    default: defaultValue,
    [propTypeSymbol]: 'BackstagePropType',
    ...(opts ? opts : {}),
    label: opts.label,
    nudgeFn: opts.nudgeFn ?? defaultNumberNudgeFn,
    nudgeMultiplier:
      typeof opts.nudgeMultiplier === 'number'
        ? opts.nudgeMultiplier
        : undefined,
    precision: typeof opts.precision === 'number' ? opts.precision : undefined,
    interpolate: isBackstageLiteMode() ? leftInterpolate : _interpolateNumber,
    deserializeAndSanitize: numberDeserializer(opts.range),
  }
}

const numberDeserializer = (range?: PropTypeConfig_Number['range']) =>
  range
    ? (json: unknown): undefined | number => {
        if (!(typeof json === 'number' && isFinite(json))) return undefined
        return clamp(json, range[0], range[1])
      }
    : _ensureNumber

const _ensureNumber = (value: unknown): undefined | number =>
  typeof value === 'number' && isFinite(value) ? value : undefined

const _interpolateNumber = (
  left: number,
  right: number,
  progression: number,
): number => {
  return left + progression * (right - left)
}

/**
 * An RGBA color prop type (components `r`, `g`, `b`, `a` in 0–1). Sequenceable; Studio shows a color picker.
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * const obj = sheet.object('key', {
 *   color: types.rgba({r: 1, g: 0.5, b: 0, a: 1}, {label: 'Tint'}),
 * })
 * obj.value.color // {r, g, b, a}
 * ```
 *
 * @param defaultValue - Initial color; defaults to opaque black
 * @param opts - Optional `{ label }` for the Studio
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#common-types
 */
export const rgba = (
  defaultValue: Rgba = {r: 0, g: 0, b: 0, a: 1},
  opts: CommonOpts = {},
): PropTypeConfig_Rgba => {
  if (process.env.NODE_ENV !== 'production') {
    validateCommonOpts('t.rgba(defaultValue, opts)', opts)

    // Lots of duplicated code and stuff that probably shouldn't be here, mostly
    // because we are still figuring out how we are doing validation, sanitization,
    // decoding, decorating.

    // Validate default value
    let valid = true
    for (const p of ['r', 'g', 'b', 'a']) {
      if (
        !Object.prototype.hasOwnProperty.call(defaultValue, p) ||
        typeof (defaultValue as $IntentionalAny)[p] !== 'number'
      ) {
        valid = false
      }
    }

    if (!valid) {
      throw new Error(
        `Argument defaultValue in t.rgba(defaultValue) must be of the shape { r: number; g: number, b: number, a: number; }.`,
      )
    }
  }

  // Clamp defaultValue components between 0 and 1
  const sanitized = {}
  for (const component of ['r', 'g', 'b', 'a']) {
    ;(sanitized as $IntentionalAny)[component] = Math.min(
      Math.max((defaultValue as $IntentionalAny)[component], 0),
      1,
    )
  }

  return {
    type: 'rgba',
    valueType: null as $IntentionalAny,
    default: decorateRgba(sanitized as Rgba),
    [propTypeSymbol]: 'BackstagePropType',
    label: opts.label,
    interpolate: isBackstageLiteMode() ? leftInterpolate : interpolateRgba,
    deserializeAndSanitize: sanitizeRgba,
  }
}

/**
 * A gradient prop type: two or more colours, each with its place from 0 to 1.
 * Sequenceable; Studio shows a bar with stops to drag and a colour picker.
 *
 * The value is a list of stops that turns into CSS as text. How the gradient is
 * drawn (its angle, or whether it's round) is up to your code.
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * const sky = sheet.object('Sky', {
 *   colors: types.gradient([
 *     {color: '#1b2a6b', at: 0},
 *     {color: '#ff9a5a', at: 1},
 *   ]),
 *   angle: 180,
 * })
 * sky.onValuesChange(({colors, angle}) => {
 *   element.style.background = `linear-gradient(${angle}deg, ${colors})`
 * })
 * ```
 *
 * @param defaultValue - The stops. Colours are `{r, g, b, a}` from 0 to 1, or hex text
 * @param opts - Optional `{ label }` for the Studio
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#gradients
 */
export const gradient = (
  defaultValue: GradientInput,
  opts: CommonOpts = {},
): PropTypeConfig_Gradient => {
  if (process.env.NODE_ENV !== 'production') {
    validateCommonOpts('t.gradient(defaultValue, opts)', opts)
  }
  const value = toGradient(defaultValue)
  if (!value) {
    throw new Error(
      `defaultValue in t.gradient(defaultValue) must have at least two stops, such as [{color: '#ff0000', at: 0}, {color: '#0000ff', at: 1}].`,
    )
  }

  return {
    type: 'gradient',
    default: value,
    valueType: null as $IntentionalAny,
    [propTypeSymbol]: 'BackstagePropType',
    label: opts.label,
    interpolate: isBackstageLiteMode() ? leftInterpolate : interpolateGradient,
    deserializeAndSanitize: sanitizeGradient,
  }
}

/**
 * A boolean prop type (a toggle in Studio).
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * // shorthand:
 * const obj = sheet.object('key', {isOn: true})
 *
 * // with a label:
 * const obj = sheet.object('key', {
 *   isOn: types.boolean(true, {
 *     label: 'Enabled'
 *   })
 * })
 * ```
 *
 * @param defaultValue - The default value (must be a boolean)
 * @param opts - Options (See usage examples)
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#common-types
 */
export const boolean = (
  defaultValue: boolean,
  opts: {
    label?: string
    interpolate?: Interpolator<boolean>
  } = {},
): PropTypeConfig_Boolean => {
  if (process.env.NODE_ENV !== 'production') {
    validateCommonOpts('t.boolean(defaultValue, opts)', opts)
    if (typeof defaultValue !== 'boolean') {
      throw new Error(
        `defaultValue in t.boolean(defaultValue) must be a boolean. ${userReadableTypeOfValue(
          defaultValue,
        )} given.`,
      )
    }
  }

  return {
    type: 'boolean',
    default: defaultValue,
    valueType: null as $IntentionalAny,
    [propTypeSymbol]: 'BackstagePropType',
    label: opts.label,
    interpolate: opts.interpolate ?? leftInterpolate,
    deserializeAndSanitize: _ensureBoolean,
  }
}

const _ensureBoolean = (val: unknown): boolean | undefined => {
  return typeof val === 'boolean' ? val : undefined
}

function leftInterpolate<T>(left: T): T {
  return left
}

/**
 * A string prop type (a text field in Studio).
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * // shorthand:
 * const obj = sheet.object('key', {message: "Animation loading"})
 *
 * // with a label:
 * const obj = sheet.object('key', {
 *   message: types.string("Animation Loading", {
 *     label: 'The Message'
 *   })
 * })
 * ```
 *
 * @param defaultValue - The default value (must be a string)
 * @param opts - The options (See usage examples)
 * @returns A string prop type
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#common-types
 */
export const string = (
  defaultValue: string,
  opts: {
    label?: string
    interpolate?: Interpolator<string>
  } = {},
): PropTypeConfig_String => {
  if (process.env.NODE_ENV !== 'production') {
    validateCommonOpts('t.string(defaultValue, opts)', opts)
    if (typeof defaultValue !== 'string') {
      throw new Error(
        `defaultValue in t.string(defaultValue) must be a string. ${userReadableTypeOfValue(
          defaultValue,
        )} given.`,
      )
    }
  }
  return {
    type: 'string',
    default: defaultValue,
    valueType: null as $IntentionalAny,
    [propTypeSymbol]: 'BackstagePropType',
    label: opts.label,
    interpolate: opts.interpolate ?? leftInterpolate,
    deserializeAndSanitize: _ensureString,
  }
}

function _ensureString(s: unknown): string | undefined {
  return typeof s === 'string' ? s : undefined
}

/**
 * A stringLiteral prop type: one of a fixed set of string values, shown as a menu or radio switch.
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * // Basic usage (menu)
 * const obj = sheet.object('key', {
 *   light: types.stringLiteral('r', {r: 'Red', g: 'Green'}),
 * })
 *
 * // Shown as a radio switch with a custom label
 * const obj = sheet.object('key', {
 *   light: types.stringLiteral('r', {r: 'Red', g: 'Green'}, {as: 'switch', label: 'Street Light'}),
 * })
 * ```
 *
 * @returns A stringLiteral prop type
 *
 * See https://backstage.unseen.co/docs/guide/build/prop-types#common-types
 */
export function stringLiteral<
  ValuesAndLabels extends {[key in string]: string},
>(
  /**
   * Default value (a string that equals one of the options)
   */
  defaultValue: Extract<keyof ValuesAndLabels, string>,
  /**
   * The options. Use the `"value": "Label"` format.
   *
   * An object like `{[value]: Label}`. Example: `{r: "Red", "g": "Green"}`
   */
  valuesAndLabels: ValuesAndLabels,
  /**
   * opts.as Determines if editor is shown as a menu or a switch. Either 'menu' or 'switch'.  Default: 'menu'
   */
  opts: {
    as?: 'menu' | 'switch'
    label?: string
    interpolate?: Interpolator<Extract<keyof ValuesAndLabels, string>>
  } = {},
): PropTypeConfig_StringLiteral<Extract<keyof ValuesAndLabels, string>> {
  return {
    type: 'stringLiteral',
    default: defaultValue,
    valuesAndLabels: {...valuesAndLabels},
    [propTypeSymbol]: 'BackstagePropType',
    valueType: null as $IntentionalAny,
    as: opts.as ?? 'menu',
    label: opts.label,
    interpolate: opts.interpolate ?? leftInterpolate,
    deserializeAndSanitize(
      json: unknown,
    ): undefined | Extract<keyof ValuesAndLabels, string> {
      if (typeof json !== 'string') return undefined
      if (Object.prototype.hasOwnProperty.call(valuesAndLabels, json)) {
        return json as $IntentionalAny
      } else {
        return undefined
      }
    },
  }
}

/** The options that both forms of {@link custom} take. */
export type CustomPropCommonOptions = {
  /** The name Studio shows in place of the prop's. */
  label?: string
  /** Settings for the prop's editor in Studio, which gets them as `options`. JSON. */
  editorOptions?: Record<string, unknown>
  /**
   * What a value looks like, in a few words, for coding agents that edit the
   * prop: `'[x1, y1, x2, y2], x from 0 to 1'`.
   */
  format?: string
  /** `false`: the prop can't have keyframes. Default `true`. */
  keyframes?: boolean
}

/** The options of {@link custom} for a new kind of value. */
export type CustomPropOptions<Value> = CustomPropCommonOptions & {
  /** The default value: any JSON. */
  default: Value
  /**
   * Checks a saved value, which can be anything, and returns it. `undefined`
   * means that it isn't valid: the prop then has its default value.
   */
  sanitize: (json: unknown) => Value | undefined
  /** The value between two keyframes. Without it, a keyframe holds its value until the next one. */
  interpolate?: Interpolator<Value>
}

/** The options of {@link custom} for a control of its own on an existing type. */
export type ExtendedPropOptions<Base extends PropTypeConfig_AllSimples> =
  CustomPropCommonOptions & {
    /** The type to extend, such as `types.number(0)`. Not a compound. */
    extends: Base
    /** A further check on values that the type itself accepts. */
    sanitize?: (value: Base['valueType']) => Base['valueType'] | undefined
    /** Replaces how the type interpolates between two keyframes. */
    interpolate?: Interpolator<Base['valueType']>
  }

/**
 * A prop type of your own: a new kind of value, or an existing type with its own
 * control in Studio. Studio finds the control by `name`: register it with
 * `studio.extend({id, propEditors: [definePropEditor({type: name, ...})]})`.
 * Production needs only this half.
 *
 * @example
 * ```ts
 * import {types} from '@unseenco/backstage'
 *
 * // A number with its own control. It stays a number in every other way
 * const dial = (value: number) =>
 *   types.custom('acme/dial', {extends: types.number(value, {range: [0, 360]})})
 *
 * // A new kind of value
 * type Point = {x: number; y: number}
 * const focalPoint = (value: Point) =>
 *   types.custom('acme/focal-point', {
 *     default: value,
 *     sanitize: (json: any): Point | undefined =>
 *       typeof json?.x === 'number' && typeof json?.y === 'number'
 *         ? {x: json.x, y: json.y}
 *         : undefined,
 *     interpolate: (a, b, t) => ({
 *       x: a.x + (b.x - a.x) * t,
 *       y: a.y + (b.y - a.y) * t,
 *     }),
 *   })
 *
 * sheet.object('Hero', {turn: dial(90), focus: focalPoint({x: 0.5, y: 0.5})})
 * ```
 *
 * @param name - The type's name. Start it with your own prefix: `'acme/dial'`.
 * @param options - `extends`, or `default` and `sanitize`; see the examples.
 *
 * See https://backstage.unseen.co/docs/guide/extend/custom-props
 */
export function custom<Base extends PropTypeConfig_AllSimples>(
  name: string,
  options: ExtendedPropOptions<Base>,
): Base
export function custom<Value>(
  name: string,
  options: CustomPropOptions<Value>,
): PropTypeConfig_Custom<Value>
export function custom(
  name: string,
  options:
    ExtendedPropOptions<PropTypeConfig_AllSimples> | CustomPropOptions<unknown>,
): PropTypeConfig_AllSimples {
  if (process.env.NODE_ENV !== 'production') validateCustom(name, options)

  const base = 'extends' in options ? options.extends : undefined
  const {editorOptions, format = base?.custom?.format} = options
  const info: CustomPropInfo = {
    name,
    ...(editorOptions && {editorOptions}),
    ...(format !== undefined && {format}),
    ...((options.keyframes ?? base?.custom?.keyframes) === false && {
      keyframes: false,
    }),
  }

  if (base) {
    const {sanitize, interpolate} =
      options as ExtendedPropOptions<PropTypeConfig_AllSimples>
    const sanitizeBase = base.deserializeAndSanitize as Sanitize
    return {
      ...base,
      label: options.label ?? base.label,
      custom: info,
      ...(interpolate && {interpolate}),
      ...(sanitize && {
        deserializeAndSanitize: oncePerObject((json) => {
          const value = sanitizeBase(json)
          if (value === undefined) return undefined
          const checked = sanitize(value as $IntentionalAny)
          // Again, so that what it returns is a value of the base type
          return checked === undefined ? undefined : sanitizeBase(checked)
        }),
      }),
    } as $IntentionalAny
  }

  const {
    default: defaultValue,
    sanitize,
    interpolate,
  } = options as CustomPropOptions<unknown>
  const sanitizeWhole = oncePerObject((json) => markWholeValue(sanitize(json)))
  return {
    type: 'custom',
    default: sanitizeWhole(defaultValue),
    valueType: null as $IntentionalAny,
    [propTypeSymbol]: 'BackstagePropType',
    label: options.label,
    custom: info,
    interpolate: interpolate
      ? (left, right, progression) =>
          markWholeValue(interpolate(left, right, progression))
      : leftInterpolate,
    deserializeAndSanitize: sanitizeWhole,
  }
}

type Sanitize = (json: unknown) => unknown

/**
 * Saved values never change in place, so the same one gives the same result.
 * Without this, a change to one prop would give the others a new object too.
 */
const oncePerObject = (sanitize: Sanitize): Sanitize => {
  const cache = new WeakMap<object, unknown>()
  return (json) => {
    if (typeof json !== 'object' || json === null) return sanitize(json)
    if (!cache.has(json)) cache.set(json, sanitize(json))
    return cache.get(json)
  }
}

const sanitizeGradient = oncePerObject(toGradient) as typeof toGradient

const validateCustom = (
  name: string,
  options:
    ExtendedPropOptions<PropTypeConfig_AllSimples> | CustomPropOptions<unknown>,
) => {
  const call = `t.custom(${JSON.stringify(name)}, options)`
  if (typeof name !== 'string' || name.trim() !== name || name.length < 3) {
    throw new Error(
      `name in t.custom(name, options) must be a string of 3 or more characters, such as "acme/dial". ${userReadableTypeOfValue(
        name,
      )} given.`,
    )
  }
  validateCommonOpts(call, options)
  if ('extends' in options) {
    const {type} = (options.extends ?? {}) as Partial<PropTypeConfig>
    if (!isLonghandPropType(options.extends)) {
      throw new Error(
        `options.extends in ${call} must be a prop type, such as types.number(0). ${userReadableTypeOfValue(
          options.extends,
        )} given.`,
      )
    }
    if (type === 'compound' || type === 'enum') {
      throw new Error(
        `options.extends in ${call} can't be a compound, because each of its props has its own keyframes. Extend one of its props, or make a new kind of value with "default" and "sanitize".`,
      )
    }
    if (options.sanitize) {
      const {default: value} = options.extends
      if (options.sanitize(value as $IntentionalAny) === undefined) {
        throw new Error(
          `options.sanitize in ${call} doesn't accept the default value of the type it extends, ${JSON.stringify(value)}.`,
        )
      }
    }
    return
  }
  if (typeof options.sanitize !== 'function') {
    throw new Error(
      `${call} needs either "extends", or "default" and a "sanitize" function.`,
    )
  }
  if (options.default == null || options.sanitize(options.default) == null) {
    throw new Error(
      `options.default in ${call} must be a value that options.sanitize accepts. ${JSON.stringify(
        options.default,
      )} given.`,
    )
  }
}

/**
 * A linear interpolator for a certain value type.
 *
 * @param left - the value to interpolate from (beginning)
 * @param right - the value to interpolate to (end)
 * @param progression - the amount of progression. Starts at 0 and ends at 1. But could overshoot in either direction
 *
 * @example
 * ```ts
 * const numberInterpolator: Interpolator<number> = (left, right, progression) => left + progression * (right - left)
 *
 * numberInterpolator(-50, 50, 0.5) === 0
 * numberInterpolator(-50, 50, 0) === -50
 * numberInterpolator(-50, 50, 1) === 50
 * numberInterpolator(-50, 50, 2) === 150 // overshoot
 * ```
 */
export type Interpolator<T> = (left: T, right: T, progression: number) => T

/** Base shape shared by all Backstage prop type configurations. */
export interface IBasePropType<
  LiteralIdentifier extends string,
  ValueType,
  DeserializeType = ValueType,
> {
  /**
   * Each prop config has a string literal identifying it. For example,
   * `assert.equal(t.number(10).type, 'number')`
   */
  type: LiteralIdentifier
  /**
   * the `valueType` is only used by typescript. It won't be present in runtime.
   */
  valueType: ValueType
  /** Internal marker distinguishing Backstage prop configs from plain values. */
  [propTypeSymbol]: 'BackstagePropType'
  /**
   * Each prop type may be given a custom label instead of the name of the sub-prop
   * it is in.
   *
   * @example
   * ```ts
   * const position = {
   *   x: t.number(0), // label would be 'x'
   *   y: t.number(0, {label: 'top'}) // label would be 'top'
   * }
   * ```
   */
  label: string | undefined
  /** Default value used when the prop has no override or keyframes. */
  default: ValueType
  /**
   * Each prop config has a `deserializeAndSanitize()` function that deserializes and sanitizes
   * any js value into one that is acceptable by this prop config, or `undefined`.
   *
   * As a rule, the value returned by this function should not hold any reference to `json` or any
   * other value referenced by the descendent props of `json`. This is to ensure that json values
   * controlled by the user can never change the values in the store. See `deserializeAndSanitize()` in
   * `t.compound()` or `t.rgba()` as examples.
   *
   * The `DeserializeType` is usually equal to `ValueType`. That is the case with
   * all simple prop configs, such as `number`, `string`, or `rgba`. However, composite
   * configs such as `compound` or `enum` may deserialize+sanitize into a partial value. For example,
   * a prop config of `t.compound({x: t.number(0), y: t.number(0)})` may deserialize+sanitize into `{x: 10}`.
   * This behavior is used by {@link SheetObject.getValues} to replace the missing sub-props
   * with their default value.
   *
   * Admittedly, this partial deserialization behavior is not what the word "deserialize"
   * typically implies in most codebases, so feel free to change this name into a more
   * appropriate one.
   *
   * Additionally, returning an `undefined` allows {@link SheetObject.getValues} to
   * replace the `undefined` with the default value of that prop.
   */
  deserializeAndSanitize: (json: unknown) => undefined | DeserializeType
}

interface ISimplePropType<
  LiteralIdentifier extends string,
  ValueType,
> extends IBasePropType<LiteralIdentifier, ValueType, ValueType> {
  interpolate: Interpolator<ValueType>
  /** Set when the type was made with {@link custom}. */
  custom?: CustomPropInfo
}

/** What Studio and coding agents need to know about a custom type. */
export type CustomPropInfo = {
  /** The name its editor is registered under. */
  name: string
  editorOptions?: Record<string, unknown>
  format?: string
  /** Only set when it can't have keyframes. */
  keyframes?: false
}

/** Number prop type configuration. */
export interface PropTypeConfig_Number extends ISimplePropType<
  'number',
  number
> {
  /** Optional min/max: saved and keyframe values are clamped to it, and Studio shows a slider. */
  range?: [min: number, max: number]
  /** Custom nudging behavior when dragging the number in the Studio. */
  nudgeFn: NumberNudgeFn
  /**
   * See {@link defaultNumberNudgeFn} to see how `nudgeMultiplier` is treated.
   */
  nudgeMultiplier: number | undefined
  /**
   * The number of decimal places to use for this prop in the Studio.
   * Falls back to the project's `numberPrecision` config, then to 3.
   */
  precision?: number
  /**
   * `'degrees'`: the value is an angle in radians that the Studio shows and
   * edits in degrees. The value itself, `range`, `nudgeMultiplier` and saved
   * state stay in radians; `precision` counts decimals of the degrees shown.
   */
  display?: 'degrees'
}

/** Function that computes a new number when the user nudges a number prop in the Studio. */
export type NumberNudgeFn = (p: {
  deltaX: number
  deltaFraction: number
  magnitude: number
  config: PropTypeConfig_Number
}) => number

/**
 * This is the default nudging behavior. It'll be used if `config.nudgeFn` is empty in {@link number} `types.number(defaultValue, config)`.
 *
 * Its behavior is as follows:
 * - If `config.nudgeMultiplier` is set, then it'll be used as the unit of incrementing/decrementing the prop's value.
 *   For example, if `types.number(0, {nudgeMultiplier: 0.5})`, then nudging the number will make its value go up/down by 0.5, so: 0, 0.5, 1.0, -0.5, ...
 *   Note that if the prop's value is, say, 0.1, then nudging it will still make its value go up/down by 0.5, so: 0.6, 1.1, -0.6, ...
 * - Otherwise, the amount of nudge will be determined based on whether the number has a range.
 *
 */
const defaultNumberNudgeFn: NumberNudgeFn = ({
  config,
  deltaX,
  deltaFraction,
  magnitude,
}) => {
  const {range} = config

  if (
    !config.nudgeMultiplier &&
    range &&
    !range.includes(Infinity) &&
    !range.includes(-Infinity)
  ) {
    return deltaFraction * (range[1] - range[0]) * magnitude
  }

  return deltaX * magnitude * (config.nudgeMultiplier ?? 1)
}

/** Boolean prop type configuration. */
export interface PropTypeConfig_Boolean extends ISimplePropType<
  'boolean',
  boolean
> {}

type CommonOpts = {
  /**
   * Each prop type may be given a custom label instead of the name of the sub-prop
   * it is in.
   *
   * @example
   * ```ts
   * const position = {
   *   x: t.number(0), // label would be 'x'
   *   y: t.number(0, {label: 'top'}) // label would be 'top'
   * }
   * ```
   */
  label?: string
}

/** Props of a compound shown together under a heading in the Details panel. */
export type PropGroup = {
  /** The heading. */
  label: string
  /** Names of the compound's own props, in the order to show them. */
  props: string[]
  /** Start collapsed. Default `false`. */
  collapsed?: boolean
}

type CompoundOpts = CommonOpts & {
  /**
   * Collapsible headings for the Details panel. Only how the list looks: values
   * and prop paths don't change. Props in no group come first.
   */
  groups?: PropGroup[]
}

/** String prop type configuration. */
export interface PropTypeConfig_String extends ISimplePropType<
  'string',
  string
> {}

/** String-literal prop type configuration (menu or switch UI in the Studio). */
export interface PropTypeConfig_StringLiteral<
  T extends string,
> extends ISimplePropType<'stringLiteral', T> {
  /** Map of allowed values to human-readable labels in the Studio. */
  valuesAndLabels: Record<T, string>
  /** Whether the Studio renders a dropdown menu or a switch control. */
  as: 'menu' | 'switch'
}

/** RGBA color prop type configuration. */
export interface PropTypeConfig_Rgba extends ISimplePropType<'rgba', Rgba> {}

/** Gradient prop type configuration. */
export interface PropTypeConfig_Gradient extends ISimplePropType<
  'gradient',
  Gradient
> {}

/** Image (texture) prop type configuration. */
export interface PropTypeConfig_Image extends ISimplePropType<'image', Asset> {
  /**
   * When `false`, Studio edits are session-only and not written to persisted
   * project state. Defaults to `true`.
   */
  persist: boolean
}
/** File asset prop type configuration. */
export interface PropTypeConfig_File extends ISimplePropType<'file', File> {
  /** The file extensions Studio lets people pick or drop. */
  accept?: string[]
}

/** Path prop type configuration. Never keyframed: a clip plays it instead. */
export interface PropTypeConfig_Path extends ISimplePropType<
  'path',
  PathValue
> {}

/** A new kind of value, made with {@link custom}. */
export interface PropTypeConfig_Custom<Value> extends ISimplePropType<
  'custom',
  Value
> {
  custom: CustomPropInfo
}

type DeepPartialCompound<Props extends UnknownValidCompoundProps> = {
  [K in keyof Props]?: DeepPartial<Props[K]>
}

type DeepPartial<Conf extends PropTypeConfig> =
  Conf extends PropTypeConfig_AllSimples
    ? Conf['valueType']
    : Conf extends PropTypeConfig_Compound<infer T>
      ? DeepPartialCompound<T>
      : never

/** Compound (nested object) prop type configuration. */
export interface PropTypeConfig_Compound<
  Props extends UnknownValidCompoundProps,
> extends IBasePropType<
  'compound',
  {[K in keyof Props]: Props[K]['valueType']},
  DeepPartialCompound<Props>
> {
  /** Child prop configurations keyed by sub-prop name. */
  props: Record<keyof Props, PropTypeConfig>
  /** Headings the Details panel shows the props under. Display only. */
  groups?: PropGroup[]
}

/** Enum (discriminated) prop type configuration with named cases. */
export interface PropTypeConfig_Enum extends IBasePropType<'enum', {}> {
  /** Prop configs for each enum case name. */
  cases: Record<string, PropTypeConfig>
  /** Case name used when no value is set. */
  defaultCase: string
}

/** Union of all simple (non-compound, non-enum) prop type configurations. */
export type PropTypeConfig_AllSimples =
  | PropTypeConfig_Number
  | PropTypeConfig_Boolean
  | PropTypeConfig_String
  | PropTypeConfig_StringLiteral<$IntentionalAny>
  | PropTypeConfig_Rgba
  | PropTypeConfig_Gradient
  | PropTypeConfig_Image
  | PropTypeConfig_File
  | PropTypeConfig_Path
  | PropTypeConfig_Custom<$IntentionalAny>

/** Any Backstage prop type configuration (simple, compound, or enum). */
export type PropTypeConfig =
  | PropTypeConfig_AllSimples
  | PropTypeConfig_Compound<$IntentionalAny>
  | PropTypeConfig_Enum

export type {UnknownShorthandCompoundProps}
