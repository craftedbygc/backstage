import type {ComponentPropsWithRef, ReactNode} from 'react'
import React, {forwardRef, useState} from 'react'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'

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
      <IconButton
        // The accessible name: the title, or aria-label when an outer Tooltip
        // shows something longer.
        label={(title ?? props['aria-label']) as string}
        {...props}
        selected={pinned}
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
      </IconButton>
    )

    return title ? <Tooltip content={title}>{button}</Tooltip> : button
  },
)

export default PinButton
