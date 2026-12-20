import React, {useId} from 'react'
import {
  FieldLabel,
  PopoverBody,
  PopoverHead,
} from '@unseenco/backstage/studio/primitives'
import styles from './BasicPopover.module.css'

/**
 * A `BasicPopover`'s content with a title and one labelled field (tray.css
 * `.pop` on the Tray-Timeline board): Tween, Marker, Sequence position and
 * Sequence length. `children` gets the id to put on the field's input.
 */
const PopoverForm: React.FC<{
  title: React.ReactNode
  label: React.ReactNode
  /** A muted line under the field. */
  help?: React.ReactNode
  children: (inputId: string) => React.ReactNode
}> = ({title, label, help, children}) => {
  const id = useId()
  return (
    <div className={styles.form}>
      <PopoverHead>{title}</PopoverHead>
      <PopoverBody className={styles.formBody}>
        <div>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          {children(id)}
        </div>
        {help ? <span className={styles.help}>{help}</span> : null}
      </PopoverBody>
    </div>
  )
}

export default PopoverForm
