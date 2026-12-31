import type {
  IBasePropType,
  PropTypeConfig,
  PropTypeConfig_AllSimples,
  PropTypeConfig_Compound,
  PropTypeConfig_Enum,
} from '@unseenco/backstage/propTypes'
import deepEqual from 'fast-deep-equal'
import type {
  PathToProp,
  PathToProp_Encoded,
} from '@unseenco/backstage-shared/utils/addresses'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {
  SerializableMap,
  SerializableValue,
} from '@unseenco/backstage-shared/utils/types'
import {stripTransientPathsFromSerializableMap} from '@unseenco/backstage-shared/utils/transientPropPaths'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import memoizeFn from '@unseenco/backstage-shared/utils/memoizeFn'

/**
 * Either compound or enum properties can be considered "composite"
 * */
export function isPropConfigComposite(
  c: PropTypeConfig,
): c is PropTypeConfig_Compound<{}> | PropTypeConfig_Enum {
  return c.type === 'compound' || c.type === 'enum'
}

/**
 * Returns the prop config at the given path. Traverses composite props until
 * it reaches the deepest prop config. Returns `undefined` if none is found.
 *
 * This is _NOT_ type-safe, so use with caution.
 */
export function getPropConfigByPath(
  parentConf: PropTypeConfig | undefined,
  path: PathToProp,
): undefined | PropTypeConfig {
  if (!parentConf) return undefined
  const [key, ...rest] = path
  if (key === undefined) return parentConf
  if (!isPropConfigComposite(parentConf)) return undefined

  const sub =
    parentConf.type === 'enum'
      ? parentConf.cases[key]
      : (parentConf as $IntentionalAny).props[key]

  return getPropConfigByPath(sub, rest)
}

/**
 * @param value - An arbitrary value. May be matching the prop's type or not
 * @param propConfig - The configuration object for a prop
 * @returns value if it matches the prop's type
 * otherwise returns the default value for the prop
 */
export function valueInProp<PropConfig extends PropTypeConfig_AllSimples>(
  value: unknown,
  propConfig: PropConfig,
): PropConfig extends IBasePropType<$IntentionalAny, $IntentionalAny, infer T>
  ? T
  : never {
  const sanitizedVal = propConfig.deserializeAndSanitize(value)
  if (sanitizedVal === undefined) {
    return propConfig.default
  } else {
    return sanitizedVal
  }
}

export function propTypeConfigPersists(conf: PropTypeConfig): boolean {
  if (conf.type === 'image') {
    return conf.persist !== false
  }
  return true
}

export function getNonPersistingPropPathEncodings(
  config: PropTypeConfig,
): ReadonlySet<PathToProp_Encoded> {
  let paths = nonPersistingPaths.get(config)
  if (!paths) {
    paths = new Set()
    addNonPersistingPaths(config, [], paths)
    nonPersistingPaths.set(config, paths)
  }
  return paths
}

const nonPersistingPaths = new WeakMap<
  PropTypeConfig,
  Set<PathToProp_Encoded>
>()

function addNonPersistingPaths(
  config: PropTypeConfig,
  path: string[],
  result: Set<PathToProp_Encoded>,
) {
  if (config.type === 'compound') {
    for (const key in config.props) {
      path.push(key)
      addNonPersistingPaths(config.props[key] as PropTypeConfig, path, result)
      path.pop()
    }
  } else if (!propTypeConfigPersists(config)) {
    result.add(encodePathToProp([...path]))
  }
}

export function stripNonPersistingPropValuesFromMap(
  map: SerializableMap,
  config: PropTypeConfig,
): SerializableMap {
  const paths = getNonPersistingPropPathEncodings(config)
  return stripTransientPathsFromSerializableMap(map, paths)
}

/**
 * The value a prop has when nothing is set on top of `underneath`: the sanitized
 * `underneath` when there is one, else the prop config's default.
 */
function valueUnderneath(
  propConfig: PropTypeConfig_AllSimples,
  underneath: unknown,
): unknown {
  if (underneath !== undefined) {
    const sanitized = propConfig.deserializeAndSanitize(underneath)
    if (sanitized !== undefined) return sanitized
  }
  return propConfig.default
}

/**
 * Returns true if `value` equals the prop config's default after sanitization.
 *
 * Pass `underneath` when the value sits on top of another layer (a non-default
 * variant over the default variant): it then counts as redundant only when it
 * equals that layer's value, if there is one.
 */
export function isPropValueEqualToDefault(
  value: unknown,
  propConfig: PropTypeConfig_AllSimples,
  underneath?: unknown,
): boolean {
  const sanitized = propConfig.deserializeAndSanitize(value)
  if (sanitized === undefined) {
    return true
  }

  return deepEqual(sanitized, valueUnderneath(propConfig, underneath))
}

/**
 * Returns a copy of `map` with static override values removed when they equal
 * their prop defaults.
 *
 * `underneath` holds the values the map sits on top of (same shape as `map`).
 * A leaf is only removed when it equals the value there, falling back to the
 * prop default for leaves it has nothing for.
 *
 * Leaves for which `keep` returns true are never removed.
 */
export function stripDefaultPropValuesFromMap(
  map: SerializableMap,
  config: PropTypeConfig,
  underneath?: SerializableMap,
  keep?: (path: PathToProp) => boolean,
  path: PathToProp = [],
): SerializableMap {
  if (config.type === 'compound') {
    const result: SerializableMap = {}

    for (const [key, value] of Object.entries(map)) {
      const subConfig = config.props[
        key as $IntentionalAny as keyof typeof config.props
      ] as PropTypeConfig | undefined

      if (!subConfig) continue

      const subUnderneath = underneath?.[key]
      if (isPropConfigComposite(subConfig)) {
        const stripped = stripDefaultPropValuesFromMap(
          value as SerializableMap,
          subConfig,
          isPlainObjectValue(subUnderneath) ? subUnderneath : undefined,
          keep,
          [...path, key],
        )
        if (Object.keys(stripped).length > 0) {
          result[key] = stripped
        }
      } else if (
        keep?.([...path, key]) ||
        !isPropValueEqualToDefault(value, subConfig, subUnderneath)
      ) {
        result[key] = value as SerializableValue
      }
    }

    return result
  }

  if (config.type === 'enum') {
    throw new Error(`Not implemented yet for enums`)
  }

  const sanitized = config.deserializeAndSanitize(map)
  if (
    sanitized !== undefined &&
    !deepEqual(sanitized, valueUnderneath(config, underneath))
  ) {
    return map
  }

  return {}
}

function isPlainObjectValue(v: unknown): v is SerializableMap {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * Returns true if the prop can be sequenced according to its config. This basically returns false for composite props
 * and paths, and true for everything else but a custom type that opts out.
 */
export function isPropConfSequencable(
  conf: PropTypeConfig,
): conf is Extract<PropTypeConfig, {interpolate: any}> {
  return (
    !isPropConfigComposite(conf) &&
    conf.type !== 'path' &&
    conf.custom?.keyframes !== false
  )
}

/**
 * This basically checks of the compound prop has at least one simple prop in its descendants.
 * In other words, if the compound props has no subs, or its subs are only compounds that eventually
 * don't have simple subs, this will return false.
 */
export const compoundHasSimpleDescendants = memoizeFn(
  (conf: PropTypeConfig_Compound<{}> | PropTypeConfig_Enum): boolean => {
    if (conf.type === 'enum') {
      throw new Error(`Not implemented yet for enums`)
    }

    for (const key in conf.props) {
      const subConf = conf.props[
        key as $IntentionalAny as keyof typeof conf.props
      ] as PropTypeConfig
      if (isPropConfigComposite(subConf)) {
        if (compoundHasSimpleDescendants(subConf)) {
          return true
        }
      } else {
        return true
      }
    }
    return false
  },
)

/**
 * Iterates recursively over the simple props of a compound prop. Returns a generator.
 *
 *
 * @param conf - The prop config
 * @param pathPrefix - The path prefix to prepend to the paths of the props
 * @returns A generator that yields the path and the config of each simple prop
 *
 *  * Example:
 * ```ts
 * const conf = types.compound({a: {b: 1, c: {d: 2}}})
 * for (const {path, conf} of iteratePropType(conf, ['foo'])) {
 *   console.log({path, conf})
 * }
 * // logs:
 * // {path: ['foo', 'a', 'b'], conf: {type: 'number', default: 1}}
 * // {path: ['foo', 'a', 'c', 'd'], conf: {type: 'number', default: 2}}
 * ```
 */
export function* iteratePropType(
  conf: PropTypeConfig,
  pathPrefix: PathToProp,
): Generator<{path: PathToProp; conf: PropTypeConfig}, void, void> {
  if (conf.type === 'compound') {
    for (const key in conf.props) {
      yield* iteratePropType(conf.props[key] as PropTypeConfig, [
        ...pathPrefix,
        key,
      ])
    }
  } else if (conf.type === 'enum') {
    throw new Error(`Not implemented yet`)
  } else {
    return yield {path: pathPrefix, conf}
  }
}
