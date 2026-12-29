import type {PropTypeConfig_Rgba} from '@unseenco/backstage/propTypes'
import {validHexRegExp} from '@unseenco/backstage-shared/utils/color'
import type {Rgba} from '@unseenco/backstage-shared/utils/color'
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
  const closedAtRef = useRef(-Infinity)

  const onChange = useCallback(
    (color: string) => {
      const withAlphaOf = ({a}: Rgba) =>
        decorateRgba(parseHexKeepingAlpha(color, a)!)
      if (!validHexRegExp.test(color.trim())) return
      if (editingTools.permanentlyChangeEach) {
        editingTools.permanentlyChangeEach(withAlphaOf)
      } else {
        editingTools.permanentlySetValue(withAlphaOf(value))
      }
    },
    [editingTools, value],
  )

  /** The alpha that the picker showed when the edit under way in it started. */
  const alphaAtStartRef = useRef<number>(undefined)
  const onPick = (color: Rgba, commit: boolean) => {
    const alphaAtStart = (alphaAtStartRef.current ??= value.a)
    if (commit) alphaAtStartRef.current = undefined

    const {temporarilyChangeEach, permanentlyChangeEach} = editingTools
    // The picker's bars round alpha to two decimals
    const keepsAlpha = Math.abs(color.a - alphaAtStart) <= 0.005
    if (keepsAlpha && temporarilyChangeEach && permanentlyChangeEach) {
      const changeEach = commit ? permanentlyChangeEach : temporarilyChangeEach
      changeEach(({a}) => decorateRgba({...color, a}))
    } else if (commit) {
      editingTools.permanentlySetValue(decorateRgba(color))
    } else {
      editingTools.temporarilySetValue(decorateRgba(color))
    }
  }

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
            temporarilySetValue={(color) => onPick(color, false)}
            permanentlySetValue={(color) => onPick(color, true)}
            discardTemporaryValue={() => {
              alphaAtStartRef.current = undefined
              editingTools.discardTemporaryValue()
            }}
          />
        </div>
      </Popover>
    </span>
  )
}

export default RgbaPropEditor
