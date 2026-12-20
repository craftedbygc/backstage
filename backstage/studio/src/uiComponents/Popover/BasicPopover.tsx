import React from 'react'
import {PopoverSurface} from '@unseenco/backstage/studio/primitives'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import PopoverArrow from './PopoverArrow'
import styles from './BasicPopover.module.css'

/**
 * A popover placed by `usePopover`, on the Popover primitive's surface
 * (tray.css `.pop`). Its content brings its own padding: `PopoverHead` and
 * `PopoverBody`, or a padded wrapper.
 */
const BasicPopover: React.FC<{
  className?: string
  showPopoverEdgeTriangle?: boolean
  children: React.ReactNode
  style?: React.CSSProperties
  ref?: React.Ref<HTMLDivElement>
}> = ({children, className, showPopoverEdgeTriangle = false, style, ref}) => (
  <PopoverSurface
    ref={ref}
    style={style}
    className={cx(styles.popover, className)}
  >
    {showPopoverEdgeTriangle ? <PopoverArrow /> : undefined}
    {children}
  </PopoverSurface>
)

export default BasicPopover
