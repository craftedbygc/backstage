import React from 'react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import styles from './KeyframeRowUI.module.css'

type IConnectorLineProps = {
  /** The index of the keyframe the connector starts at (`data-conn-index`). */
  index: number
  isPopoverOpen: boolean
  isSelected: boolean
  connectorLengthInUnitSpace: number
  tweenLabel?: string
}

/**
 * The line between two keyframes (`.span` on the boards), with the tween's
 * name when it has one. A plain element: the track handles its drag, click and
 * menu (`useKeyframeTrackGestures`).
 */
export function ConnectorLine(props: IConnectorLineProps) {
  const line = (
    <div
      className={styles.spanHit}
      data-conn-index={props.index}
      data-open={props.isPopoverOpen ? '' : undefined}
      style={{
        width: `calc(var(--unitSpaceToScaledSpaceMultiplier) * ${props.connectorLengthInUnitSpace}px)`,
      }}
    >
      <div
        className={styles.span}
        data-sel={props.isSelected ? '' : undefined}
      />
      {props.tweenLabel ? (
        <div className={styles.tween}>{props.tweenLabel}</div>
      ) : null}
    </div>
  )

  return props.tweenLabel ? (
    <Tooltip content={props.tweenLabel} delay={300}>
      {line}
    </Tooltip>
  ) : (
    line
  )
}
