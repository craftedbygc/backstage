import React from 'react'
import styles from './CopyCheckbox.module.css'

/**
 * Stands in for an object's icon while values are copied: ticks the objects
 * to paste to. The object the values came from shows ticked and disabled.
 */
export const CopyCheckbox: React.FC<{
  checked: boolean
  isSource: boolean
  onToggle: () => void
}> = ({checked, isSource, onToggle}) => (
  <input
    type="checkbox"
    className={styles.box}
    checked={isSource || checked}
    disabled={isSource}
    title={isSource ? 'Values copied from here' : 'Paste values to this object'}
    aria-label={isSource ? 'Copied from' : 'Paste values to this object'}
    onClick={(e) => e.stopPropagation()}
    onChange={onToggle}
  />
)
