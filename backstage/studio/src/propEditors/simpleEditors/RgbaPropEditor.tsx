import type {PropTypeConfig_Rgba} from '@unseenco/backstage/propTypes'
import {validHexRegExp} from '@unseenco/backstage-shared/utils/color'
import {
  decorateRgba,
  rgba2hex,
  rgb2hex,
  formatAlphaSuffix,
  parseHexKeepingAlpha,
} from '@unseenco/backstage-shared/utils/color'
import React, {useCallback, useLayoutEffect, useRef, useState} from 'react'
import {RgbaColorPicker} from '@unseenco/backstage/studio/uiComponents/colorPicker'
import {Popover} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import BasicStringInput from '@unseenco/backstage/studio/uiComponents/form/BasicStringInput'
import styles from './RgbaPropEditor.module.css'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'

const noop = () => {}

function RgbaPropEditor({
  editingTools,
  value,
  mixed,
  autoFocus,
  hostClickRef,
}: ISimplePropEditorReactProps<PropTypeConfig_Rgba>) {
  const swatchRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  // An outside press closes the picker on pointerdown; the click that follows
  // on the chip must not reopen it.
  const closedAtRef = useRef(0)

  const onChange = useCallback(
    (color: string) => {
      const parsed = parseHexKeepingAlpha(color, value.a)
      if (!parsed) return
      editingTools.permanentlySetValue(decorateRgba(parsed))
    },
    [editingTools, value.a],
  )

  const onOpenChange = useCallback((next: boolean) => {
    if (!next) closedAtRef.current = performance.now()
    setOpen(next)
  }, [])

  const togglePicker = useCallback(() => {
    setOpen((wasOpen) => {
      if (wasOpen) return false
      return performance.now() - closedAtRef.current > 250
    })
  }, [])

  useLayoutEffect(() => {
    if (!hostClickRef) return
    hostClickRef.current = togglePicker
    return () => {
      hostClickRef.current = null
    }
  }, [hostClickRef, togglePicker])

  const alphaSuffix = mixed ? '' : formatAlphaSuffix(value.a)

  return (
    <span className={styles.root}>
      <BasicStringInput
        value={rgb2hex(value)}
        mixed={mixed}
        temporarilySetValue={noop}
        discardTemporaryValue={noop}
        permanentlySetValue={onChange}
        isValid={(v) => !!v.match(validHexRegExp)}
        autoFocus={autoFocus}
        fitContent
      />
      {alphaSuffix && <span className={styles.alpha}>{alphaSuffix}</span>}
      <button
        ref={swatchRef}
        type="button"
        className={styles.swatch}
        data-mixed={mixed ? '' : undefined}
        aria-label="Pick colour"
        onClick={(e) => {
          // Don't also fire the chip host handler (would toggle twice).
          e.stopPropagation()
          togglePicker()
        }}
      >
        {!mixed && <i style={{background: rgba2hex(value)}} />}
      </button>
      <Popover
        open={open}
        onOpenChange={onOpenChange}
        anchor={swatchRef}
        align="end"
        bare
      >
        {/* Portal content still bubbles through the React tree to the chip host.
            Stop that so a saturation/hue drag mouseup→click does not toggle-close. */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <RgbaColorPicker
            color={{r: value.r, g: value.g, b: value.b, a: value.a}}
            temporarilySetValue={(color) => {
              editingTools.temporarilySetValue(decorateRgba(color))
            }}
            permanentlySetValue={(color) => {
              editingTools.permanentlySetValue(decorateRgba(color))
            }}
            discardTemporaryValue={editingTools.discardTemporaryValue}
          />
        </div>
      </Popover>
    </span>
  )
}

export default RgbaPropEditor
