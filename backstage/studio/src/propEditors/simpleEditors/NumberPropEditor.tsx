import type {PropTypeConfig_Number} from '@unseenco/backstage/propTypes'
import {useSetting} from '@unseenco/backstage/studio/settings/settings'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import {
  degreesToRadians,
  radiansToDegrees,
} from '@unseenco/backstage-shared/propTypes/degrees'
import {roundNumberToPrecision} from '@unseenco/backstage-shared/propTypes/numberPrecision'
import React, {useCallback, useMemo} from 'react'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'

/** The config with its range and step in degrees, for an angle shown in degrees. */
function inDegrees(config: PropTypeConfig_Number): PropTypeConfig_Number {
  return {
    ...config,
    range: config.range && [
      roundNumberToPrecision(radiansToDegrees(config.range[0]), 6),
      roundNumberToPrecision(radiansToDegrees(config.range[1]), 6),
    ],
    nudgeMultiplier:
      config.nudgeMultiplier && radiansToDegrees(config.nudgeMultiplier),
  }
}

function NumberPropEditor({
  propConfig,
  editingTools,
  value,
  mixed,
  autoFocus,
  label,
  embedded,
  contentPadding,
}: ISimplePropEditorReactProps<PropTypeConfig_Number> & {
  embedded?: boolean
  /** Overrides BasicNumberInput inner row padding (default `0 10px`). */
  contentPadding?: string
}) {
  // The prop's own precision or its project's, if either is set in code.
  const defaultPrecision = useSetting('numberPrecision')
  const precision = propConfig.precision ?? defaultPrecision

  // Everything the input handles is in degrees; only what it sets is converted.
  const asDegrees = propConfig.display === 'degrees'
  const shownConfig = useMemo(
    () => (asDegrees ? inDegrees(propConfig) : propConfig),
    [propConfig, asDegrees],
  )

  const nudge = useCallback(
    (params: {deltaX: number; deltaFraction: number; magnitude: number}) => {
      return shownConfig.nudgeFn({...params, config: shownConfig})
    },
    [shownConfig],
  )

  const {temporarilySetValue, permanentlySetValue} = editingTools
  const {temporarilyChangeEach, permanentlyChangeEach} = editingTools

  const mixedNumbers = useMemo(() => {
    if (!mixed || !temporarilyChangeEach || !permanentlyChangeEach) return
    const offsetBy = (delta: number) => (start: number) =>
      asDegrees
        ? degreesToRadians(radiansToDegrees(start) + delta, precision)
        : roundNumberToPrecision(start + delta, precision)
    return {
      temporarilyOffset: (delta: number) =>
        temporarilyChangeEach(offsetBy(delta)),
      permanentlyOffset: (delta: number) =>
        permanentlyChangeEach(offsetBy(delta)),
    }
  }, [
    mixed,
    temporarilyChangeEach,
    permanentlyChangeEach,
    asDegrees,
    precision,
  ])

  return (
    <BasicNumberInput
      value={
        asDegrees
          ? roundNumberToPrecision(radiansToDegrees(value), precision)
          : value
      }
      suffix={asDegrees ? '°' : undefined}
      temporarilySetValue={
        asDegrees
          ? (v) => temporarilySetValue(degreesToRadians(v, precision))
          : temporarilySetValue
      }
      discardTemporaryValue={editingTools.discardTemporaryValue}
      permanentlySetValue={
        asDegrees
          ? (v) => permanentlySetValue(degreesToRadians(v, precision))
          : permanentlySetValue
      }
      mixed={mixedNumbers}
      range={shownConfig.range}
      nudge={nudge}
      precision={precision}
      autoFocus={autoFocus}
      label={label}
      embedded={embedded}
      contentPadding={contentPadding}
    />
  )
}

export default NumberPropEditor
