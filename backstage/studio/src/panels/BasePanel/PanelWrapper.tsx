import React from 'react'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {usePanel} from './BasePanel'
import PanelResizers from './PanelResizers'
import styles from './BasePanel.module.css'

type PanelWrapperProps = React.HTMLAttributes<HTMLDivElement> & {
  ref?: React.Ref<HTMLDivElement>
  /** Docked panes fill their slot, which draws the card. */
  docked?: boolean
  showResizers?: boolean
}

/** A floating pane's card, positioned from its stored panel position. */
const PanelWrapper: React.FC<PanelWrapperProps> = ({
  ref,
  style,
  className,
  children,
  docked = false,
  showResizers = true,
  ...otherProps
}) => {
  const {dims} = usePanel()

  return (
    <div
      ref={ref}
      {...otherProps}
      className={cx(styles.wrapper, className)}
      data-floating={docked ? undefined : ''}
      style={
        docked
          ? {
              position: 'relative',
              width: '100%',
              height: '100%',
              top: 0,
              left: 0,
              ...style,
            }
          : {
              width: dims.width + 'px',
              height: dims.height + 'px',
              top: dims.top + 'px',
              left: dims.left + 'px',
              ...style,
            }
      }
    >
      {showResizers && <PanelResizers />}
      {children}
    </div>
  )
}

export default PanelWrapper
