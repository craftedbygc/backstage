import React from 'react'
import styles from './ColorPicker.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

interface Props {
  className?: string
  top?: number
  left: number
  color: string
  /** Draws a checkerboard under the colour (for transparency). */
  checker?: boolean
}

/** The picker's knob. Styled by `.interactive:focus .knob` in the module. */
export const Pointer = ({
  className,
  color,
  left,
  top = 0.5,
  checker,
}: Props): React.JSX.Element => {
  const style = {
    top: `${top * 100}%`,
    left: `${left * 100}%`,
  }

  return (
    <div
      style={style}
      className={cx(styles.knob, checker && styles.knobAlpha, className)}
    >
      <div className={styles.knobFill} style={{backgroundColor: color}} />
    </div>
  )
}
