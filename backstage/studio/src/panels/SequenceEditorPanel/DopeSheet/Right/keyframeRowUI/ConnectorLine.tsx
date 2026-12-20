import React, {useLayoutEffect, useRef, useState} from 'react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import styles from './KeyframeRowUI.module.css'

type IConnectorLineProps = React.PropsWithChildren<{
  isPopoverOpen: boolean
  openPopover?: (event: React.MouseEvent) => void
  isSelected: boolean
  connectorLengthInUnitSpace: number
  tweenLabel?: string
  ref?: React.Ref<HTMLDivElement>
}>

/** The line between two keyframes (`.span` on the boards). */
export function ConnectorLine(props: IConnectorLineProps) {
  const hasTweenLabel = !!props.tweenLabel
  const [isHovered, setIsHovered] = useState(false)
  const wasPopoverOpenRef = useRef(props.isPopoverOpen)
  /** Skips one `mouseenter` after the ease popover closes (overlay removal refires it). */
  const ignoreNextMouseEnterRef = useRef(false)

  useLayoutEffect(() => {
    if (props.isPopoverOpen) {
      setIsHovered(false)
    } else if (wasPopoverOpenRef.current) {
      setIsHovered(false)
      ignoreNextMouseEnterRef.current = true
    }
    wasPopoverOpenRef.current = props.isPopoverOpen
  }, [props.isPopoverOpen])

  return (
    <>
      <Tooltip content={props.tweenLabel} disabled={!hasTweenLabel} delay={300}>
        <div
          ref={props.ref}
          className={styles.spanHit}
          style={{
            width: `calc(var(--unitSpaceToScaledSpaceMultiplier) * ${props.connectorLengthInUnitSpace}px)`,
          }}
          onMouseEnter={() => {
            if (ignoreNextMouseEnterRef.current) {
              ignoreNextMouseEnterRef.current = false
              return
            }
            setIsHovered(true)
          }}
          onMouseMove={() => {
            if (ignoreNextMouseEnterRef.current) {
              ignoreNextMouseEnterRef.current = false
            }
            if (!props.isPopoverOpen) {
              setIsHovered(true)
            }
          }}
          onMouseLeave={() => {
            setIsHovered(false)
            ignoreNextMouseEnterRef.current = false
          }}
          onClick={(e) => {
            setIsHovered(false)
            props.openPopover?.(e)
          }}
        >
          <div
            className={styles.span}
            data-sel={props.isSelected ? '' : undefined}
            data-hover={isHovered && !props.isPopoverOpen ? '' : undefined}
            data-open={props.isPopoverOpen ? '' : undefined}
          />
          {hasTweenLabel ? (
            <div className={styles.tween}>{props.tweenLabel}</div>
          ) : undefined}
        </div>
      </Tooltip>
      {props.children}
    </>
  )
}
