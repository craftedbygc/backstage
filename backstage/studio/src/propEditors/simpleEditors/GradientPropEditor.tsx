import type {PropTypeConfig_Gradient} from '@unseenco/backstage/propTypes'
import {toGradient} from '@unseenco/backstage-shared/gradients/gradient'
import {Popover} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import React, {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {GradientEditor} from './GradientEditor'
import styles from './GradientPropEditor.module.css'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'

/** The gradient as a strip in the prop's row, which opens its editor. */
function GradientPropEditor({
  editingTools,
  value,
  mixed,
  autoFocus,
  hostClickRef,
}: ISimplePropEditorReactProps<PropTypeConfig_Gradient>) {
  const openerRef = useRef<HTMLButtonElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  // The value of a keyframe comes as it's saved
  const gradient = useMemo(() => toGradient(value)!, [value])

  useLayoutEffect(() => {
    if (!hostClickRef) return
    hostClickRef.current = () => setIsOpen((wasOpen) => !wasOpen)
    return () => {
      hostClickRef.current = null
    }
  }, [hostClickRef])

  return (
    <span className={styles.root}>
      <button
        ref={openerRef}
        type="button"
        className={styles.strip}
        data-mixed={mixed ? '' : undefined}
        aria-label={mixed ? 'Edit gradient, mixed' : 'Edit gradient'}
        aria-expanded={isOpen}
        autoFocus={autoFocus}
        onClick={(e) => {
          // Don't also fire the chip host handler (would toggle twice).
          e.stopPropagation()
          setIsOpen(!isOpen)
        }}
      >
        {!mixed && (
          <i style={{background: `linear-gradient(90deg, ${gradient})`}} />
        )}
      </button>
      <Popover
        open={isOpen}
        onOpenChange={setIsOpen}
        opener={openerRef}
        align="end"
        aria-label="Gradient"
        bare
      >
        {/* What's in the popover still bubbles through the React tree to the
            chip host, whose click would close it. */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <GradientEditor gradient={gradient} editingTools={editingTools} />
        </div>
      </Popover>
    </span>
  )
}

export default GradientPropEditor
