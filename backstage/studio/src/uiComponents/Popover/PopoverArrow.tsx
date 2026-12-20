import React, {useContext} from 'react'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import ArrowContext from './ArrowContext'
import styles from './BasicPopover.module.css'

/**
 * The arrow on a `BasicPopover`'s edge (tray.css `.arrow`), placed by
 * `PopoverPositioner` through `ArrowContext`.
 */
const PopoverArrow: React.FC<{
  className?: string
  ref?: React.Ref<HTMLDivElement>
}> = ({className, ref}) => {
  const arrowStyle = useContext(ArrowContext)
  return (
    <div
      className={cx(styles.arrowAnchor, className)}
      ref={ref}
      style={arrowStyle}
      aria-hidden="true"
    >
      <div className={styles.arrow} />
    </div>
  )
}

export default PopoverArrow
