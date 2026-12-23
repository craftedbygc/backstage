import React from 'react'
import {Checkbox} from '@unseenco/backstage/studio/primitives/Checkbox/Checkbox'

/**
 * Stands in for an object's icon while objects are being ticked: those to paste
 * copied values to, or to add an animation to.
 */
export const ObjectTickBox: React.FC<{
  checked: boolean
  disabled: boolean
  title: string
  onToggle: () => void
}> = ({checked, disabled, title, onToggle}) => (
  <Checkbox
    checked={checked}
    disabled={disabled}
    title={title}
    aria-label={title}
    onClick={(e) => e.stopPropagation()}
    onCheckedChange={onToggle}
  />
)
