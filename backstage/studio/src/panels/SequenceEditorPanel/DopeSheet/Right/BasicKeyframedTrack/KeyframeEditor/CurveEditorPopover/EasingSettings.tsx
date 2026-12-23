import React, {useEffect, useRef, useState} from 'react'
import {IconButton, Tooltip} from '@unseenco/backstage/studio/primitives'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import {Check, Copy} from '@unseenco/backstage/studio/uiComponents/icons'
import {copyText} from '@unseenco/backstage/studio/utils/copyText'
import {roundEasing} from './shared'
import type {Easing} from './shared'
import styles from './CurveEditorPopover.module.css'

type IProps = {
  easing: Easing
  /** Of the tween in seconds, if it is in seconds. */
  duration: number | undefined
  onChange: (easing: Easing) => void
}

/** The numbers of a spring or bounce, and an easing as code to copy. */
const EasingSettings: React.FC<IProps> = ({easing, duration, onChange}) => {
  const code = codeOfEasing(easing, duration)
  return (
    <>
      {easing === 'hold' ? (
        <span className={styles.hint}>Jumps at the next keyframe</span>
      ) : Array.isArray(easing) ? (
        <code className={styles.code}>{code}</code>
      ) : easing.type === 'spring' ? (
        <EaseNumber
          label="Bounciness"
          value={easing.bounce}
          // More than 0.9 is allowed, but only buzzes.
          range={[0, 0.9]}
          max={0.95}
          precision={2}
          onChange={(bounce) => onChange({type: 'spring', bounce})}
        />
      ) : (
        <>
          <EaseNumber
            key="count"
            label="Bounces"
            value={easing.count}
            range={[1, 8]}
            precision={0}
            onChange={(count) => onChange({...easing, count})}
          />
          <EaseNumber
            key="height"
            label="Height"
            value={easing.height}
            range={[0.05, 0.95]}
            min={0.01}
            precision={2}
            onChange={(height) => onChange({...easing, height})}
          />
        </>
      )}
      {code && <CopyButton key={code} code={code} />}
    </>
  )
}

export default EasingSettings

/** The easing for CSS, or for Anime.js. A bounce has no equivalent. */
export function codeOfEasing(
  easing: Easing,
  duration: number | undefined,
): string | undefined {
  if (easing === 'hold') return undefined
  if (Array.isArray(easing)) {
    return `cubic-bezier(${roundEasing(easing).join(', ')})`
  }
  if (easing.type === 'bounce' || duration === undefined) return undefined
  return `spring({bounce: ${easing.bounce}, duration: ${animejsDuration(
    easing.bounce,
    duration,
  )}})`
}

/**
 * The `duration` in ms that makes an Anime.js spring settle in the length of the tween.
 * Theirs is how long one swing takes, not how long the spring moves.
 */
function animejsDuration(bounce: number, seconds: number): number {
  return Math.round(seconds * 1000 * ((2 * Math.PI) / 7) * (1 - bounce))
}

const EaseNumber: React.FC<{
  label: string
  value: number
  /** Of the slider. */
  range: [min: number, max: number]
  /** What can be typed, when that is more than the slider's range. */
  min?: number
  max?: number
  precision: number
  onChange: (value: number) => void
}> = ({
  label,
  value,
  range,
  min = range[0],
  max = range[1],
  precision,
  onChange,
}) => {
  // While dragging or typing, what to go back to.
  const before = useRef<number | null>(null)
  return (
    <div className={styles.number}>
      <BasicNumberInput
        label={label}
        value={value}
        range={range}
        precision={precision}
        isValid={(v) => v >= min && v <= max}
        nudge={({deltaFraction}) => deltaFraction * (range[1] - range[0])}
        temporarilySetValue={(v) => {
          before.current ??= value
          onChange(v)
        }}
        discardTemporaryValue={() => {
          if (before.current !== null) onChange(before.current)
          before.current = null
        }}
        permanentlySetValue={(v) => {
          before.current = null
          onChange(v)
        }}
      />
    </div>
  )
}

const CopyButton: React.FC<{code: string}> = ({code}) => {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timeout)
  }, [copied])
  return (
    <Tooltip content={copied ? 'Copied' : `Copy ${code}`}>
      <IconButton
        label={`Copy ${code}`}
        size="sm"
        onClick={() => void copyText(code).then(setCopied)}
      >
        {copied ? <Check /> : <Copy />}
      </IconButton>
    </Tooltip>
  )
}
