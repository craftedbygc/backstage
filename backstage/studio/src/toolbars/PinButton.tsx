import styled from 'styled-components'
import type {ComponentPropsWithRef, ReactNode} from 'react'
import React, {forwardRef, useState} from 'react'
import {Container as ToolbarIconButtonContainer} from '@unseenco/backstage/studio/uiComponents/toolbar/ToolbarIconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'

const Container = styled(ToolbarIconButtonContainer)<{pinned?: boolean}>`
  color: ${({pinned}) => (pinned ? 'rgba(255, 255, 255, 0.8)' : '#A8A8A9')};

  background: ${({pinned}) =>
    pinned ? 'var(--studio-legacy-accent)' : undefined};

  &:hover {
    background: ${({pinned}) =>
      pinned ? 'var(--studio-accent-hover)' : undefined};
  }

  &:active {
    background: ${({pinned}) =>
      pinned ? 'var(--studio-accent-active)' : undefined};
  }
`

interface PinButtonProps extends ComponentPropsWithRef<'button'> {
  icon: ReactNode
  pinHintIcon: ReactNode
  unpinHintIcon: ReactNode
  hint?: boolean
  pinned?: boolean
  title?: string
}

const PinButton = forwardRef<HTMLButtonElement, PinButtonProps>(
  (
    {children, hint, pinned, icon, pinHintIcon, unpinHintIcon, title, ...props},
    ref,
  ) => {
    const [hovered, setHovered] = useState(false)
    const showHint = hovered || hint

    const button = (
      <Container
        aria-label={title}
        {...props}
        pinned={pinned}
        ref={ref}
        onMouseOver={(e) => {
          setHovered(true)
          props.onMouseOver?.(e)
        }}
        onMouseOut={(e) => {
          setHovered(false)
          props.onMouseOut?.(e)
        }}
      >
        {/* Necessary for hover to work properly. */}
        <div
          style={{
            pointerEvents: 'none',
            width: 'fit-content',
            height: 'fit-content',
            inset: 0,
          }}
        >
          {showHint && !pinned
            ? pinHintIcon
            : showHint && pinned
            ? unpinHintIcon
            : icon}
        </div>
        {children}
      </Container>
    )

    return title ? <Tooltip content={title}>{button}</Tooltip> : button
  },
)

export default PinButton
