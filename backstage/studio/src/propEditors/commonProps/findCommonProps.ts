import type {
  PropTypeConfig,
  PropTypeConfig_AllSimples,
  PropTypeConfig_Compound,
  PropTypeConfig_Number,
  PropTypeConfig_StringLiteral,
} from '@unseenco/backstage/propTypes'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {getSetting} from '@unseenco/backstage/studio/settings/settings'
import deepEqual from 'fast-deep-equal'

type Compound = PropTypeConfig_Compound<$IntentionalAny>

/**
 * The props that every one of the objects has: at the same path, with the same
 * type. Labels, groups and order are those of the first.
 */
export function findCommonProps([first, ...others]: Compound[]): Compound {
  const props: Record<string, PropTypeConfig> = {}
  for (const [key, conf] of Object.entries(first.props)) {
    const same = others.map(({props: theirs}): PropTypeConfig | undefined =>
      // Not one that all objects inherit, such as `toString`
      Object.prototype.hasOwnProperty.call(theirs, key)
        ? theirs[key]
        : undefined,
    )
    const common = inCommon(conf, same)
    if (common) props[key] = common
  }

  const groups = first.groups
    ?.map((group) => ({
      ...group,
      props: group.props.filter((key) => key in props),
    }))
    .filter((group) => group.props.length > 0)
  return {...first, props, groups}
}

function inCommon(
  first: PropTypeConfig,
  others: Array<PropTypeConfig | undefined>,
): PropTypeConfig | undefined {
  if (first.type === 'enum') return undefined
  const same = others.filter((other) => other?.type === first.type)
  if (same.length < others.length) return undefined

  if (first.type === 'compound') {
    const common = findCommonProps([first, ...(same as Compound[])])
    return Object.keys(common.props).length > 0 ? common : undefined
  }
  return simpleInCommon(first, same as PropTypeConfig_AllSimples[])
}

function simpleInCommon(
  conf: PropTypeConfig_AllSimples,
  same: PropTypeConfig_AllSimples[],
): PropTypeConfig | undefined {
  let first = conf
  if (!same.every(({custom}) => custom?.name === conf.custom?.name)) {
    // Of one base type, but with different controls: the base type's own fits all
    if (conf.type === 'custom') return undefined
    first = {...conf, custom: undefined}
  }
  if (first.type === 'number') {
    return withCommonDisplay(first, same as PropTypeConfig_Number[])
  }
  if (first.type === 'stringLiteral') {
    const options = (other: PropTypeConfig_AllSimples) =>
      Object.keys(
        (other as PropTypeConfig_StringLiteral<string>).valuesAndLabels,
      ).sort()
    return same.every((other) => deepEqual(options(other), options(first)))
      ? first
      : undefined
  }
  return first
}

/**
 * A plain field where the ranges differ, with the decimals of the most precise
 * and the smallest step for dragging. Each object still keeps to its own range and precision.
 */
function withCommonDisplay(
  first: PropTypeConfig_Number,
  others: PropTypeConfig_Number[],
): PropTypeConfig_Number {
  const sameRange = others.every(({range}) => deepEqual(range, first.range))
  const sameUnit = others.every(({display}) => display === first.display)
  const samePrecision = others.every((o) => o.precision === first.precision)
  const sameStep = others.every(
    (o) => o.nudgeMultiplier === first.nudgeMultiplier,
  )
  if (sameRange && sameUnit && samePrecision && sameStep) return first
  return {
    ...first,
    precision: samePrecision
      ? first.precision
      : Math.max(
          ...[first, ...others].map(
            ({precision}) => precision ?? getSetting('numberPrecision'),
          ),
        ),
    nudgeMultiplier: sameStep
      ? first.nudgeMultiplier
      : Math.min(
          ...[first, ...others].map(
            ({nudgeMultiplier}) => nudgeMultiplier ?? 1,
          ),
        ),
    range: sameRange ? first.range : undefined,
    display: sameUnit ? first.display : undefined,
  }
}
