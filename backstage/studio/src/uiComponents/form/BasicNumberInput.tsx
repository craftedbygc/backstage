import {
  getStudioRect,
  toStudioPx,
} from '@unseenco/backstage/studio/styles/studioScale'
import {getSetting} from '@unseenco/backstage/studio/settings/settings'
import {clamp, isInteger} from 'lodash-es'
import type {MutableRefObject} from 'react'
import {useEffect, useLayoutEffect} from 'react'
import {useState} from 'react'
import React, {useMemo, useRef} from 'react'
import styles from './BasicNumberInput.module.css'
import {mergeRefs} from 'react-merge-refs'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import useOnClickOutside from '@unseenco/backstage/studio/uiComponents/useOnClickOutside'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {
  DEFAULT_NUMBER_PRECISION,
  roundNumberToPrecision,
} from '@unseenco/backstage-shared/propTypes/numberPrecision'

type IState_NoFocus = {
  mode: 'noFocus'
}

type IState_EditingViaKeyboard = {
  mode: 'editingViaKeyboard'
  currentEditedValueInString: string
  valueBeforeEditing: number
}

type IState_Dragging = {
  mode: 'dragging'
  /** Dragging mixed values shows how far they've moved. */
  isOffset: boolean
}

type IState = IState_NoFocus | IState_EditingViaKeyboard | IState_Dragging

/** What a control shows for several values that aren't the same. */
export const MIXED = 'Mixed'

const alwaysValid = (v: number) => true

/** Absolute scrub / fill chrome only work when both ends are finite. */
function isBoundedNumberRange(
  range: [number, number] | undefined,
): range is [number, number] {
  return !!range && Number.isFinite(range[0]) && Number.isFinite(range[1])
}

/** The fill's 1px right border is the handle. */
const HANDLE_HALF_WIDTH_PX = 0.5
/** Gap between handle edge and where the value would sit when right-anchored. */
const VALUE_ANCHOR_GAP_PX = 10
/** Extra travel before flipping back to right anchor (avoids flicker at the threshold). */
const VALUE_ANCHOR_HYSTERESIS_PX = 8
/** Minimum gap between the label and a handle-following value. */
const VALUE_LABEL_GAP_PX = 8

type ValueAnchorLayout = {
  containerWidth: number
  contentPadLeft: number
  contentPadRight: number
  valueWidth: number
  /** Right edge of the label (content-relative), 0 when there is none. */
  labelRight: number
}

function rightAnchoredValueLeftEdge(layout: ValueAnchorLayout): number {
  const contentWidth =
    layout.containerWidth - layout.contentPadLeft - layout.contentPadRight
  return layout.contentPadLeft + contentWidth - layout.valueWidth
}

function shouldFollowHandle(
  handleCenterX: number,
  layout: ValueAnchorLayout,
): boolean {
  const valueLeft = rightAnchoredValueLeftEdge(layout)
  return handleCenterX + HANDLE_HALF_WIDTH_PX + VALUE_ANCHOR_GAP_PX >= valueLeft
}

function shouldAnchorValueToRight(
  handleCenterX: number,
  layout: ValueAnchorLayout,
): boolean {
  const valueLeft = rightAnchoredValueLeftEdge(layout)
  return (
    handleCenterX +
      HANDLE_HALF_WIDTH_PX +
      VALUE_ANCHOR_GAP_PX +
      VALUE_ANCHOR_HYSTERESIS_PX <
    valueLeft
  )
}

/** Left edge of the value box when it sits just left of the scrub handle. */
function valueLeftPxBesideHandle(
  percentage: number,
  layout: ValueAnchorLayout,
): number {
  const handleCenterX = percentage * layout.containerWidth
  return (
    handleCenterX -
    layout.contentPadLeft -
    HANDLE_HALF_WIDTH_PX -
    VALUE_ANCHOR_GAP_PX -
    layout.valueWidth
  )
}

function valueAnchorLayoutsEqual(
  a: ValueAnchorLayout,
  b: ValueAnchorLayout,
): boolean {
  return (
    a.containerWidth === b.containerWidth &&
    a.contentPadLeft === b.contentPadLeft &&
    a.contentPadRight === b.contentPadRight &&
    a.valueWidth === b.valueWidth &&
    a.labelRight === b.labelRight
  )
}

/** Hysteresis mode for value placement; updated during render when percentage changes. */
function updateValueAnchorMode(
  modeRef: MutableRefObject<'right' | 'handle'>,
  percentage: number,
  layout: ValueAnchorLayout,
): 'right' | 'handle' {
  const handleCenterX = percentage * layout.containerWidth
  // Beside the handle the value would cover the label on narrow chips, so
  // stay right-anchored unless it clears the label.
  if (
    valueLeftPxBesideHandle(percentage, layout) <
    layout.labelRight + VALUE_LABEL_GAP_PX
  ) {
    modeRef.current = 'right'
    return 'right'
  }
  let mode = modeRef.current
  if (mode === 'right' && shouldFollowHandle(handleCenterX, layout)) {
    mode = 'handle'
  } else if (
    mode === 'handle' &&
    shouldAnchorValueToRight(handleCenterX, layout)
  ) {
    mode = 'right'
  }
  modeRef.current = mode
  return mode
}

/**
 * How to drag several values that aren't the same: each moves by `delta` from
 * where it was when the drag started.
 */
export type MixedNumbers = {
  temporarilyOffset: (delta: number) => void
  permanentlyOffset: (delta: number) => void
}

export type BasicNumberInputNudgeFn = (params: {
  deltaX: number
  deltaFraction: number
  magnitude: number
}) => number

const BasicNumberInput: React.FC<{
  value: number
  temporarilySetValue: (v: number) => void
  discardTemporaryValue: () => void
  permanentlySetValue: (v: number) => void
  className?: string
  range?: [min: number, max: number]
  isValid?: (v: number) => boolean
  inputRef?: MutableRefObject<HTMLInputElement | null>
  /**
   * Called when the user hits Enter. One of the *SetValue() callbacks will be called
   * before this, so use this for UI purposes such as closing a popover.
   */
  onBlur?: () => void
  nudge: BasicNumberInputNudgeFn
  autoFocus?: boolean
  precision?: number
  /** Optional label rendered inside the track (details pane Dialkit layout). */
  label?: string
  /**
   * When true, skip own chip surface (parent chip already paints it).
   * Details-pane number rows pass this so brightness matches other controls.
   */
  embedded?: boolean
  /** Inner row padding; default `0 10px` embedded, `0 8px` standalone. Pass `0` when the parent already insets horizontally. */
  contentPadding?: string
  /** The input's id, for a `FieldLabel`'s `htmlFor`. */
  id?: string
  /** A suffix after the value, such as `s`, in standalone fields. */
  unit?: string
  /** Shown right after the value while it isn't being edited, such as `°`. */
  suffix?: string
  /**
   * Set while the input edits several values that aren't the same. It shows
   * "Mixed" instead of `value`: typing sets them all, dragging moves each.
   */
  mixed?: MixedNumbers
}> = (propsA) => {
  const [stateRef] = useRefAndState<IState>({mode: 'noFocus'})
  const isValid = propsA.isValid ?? alwaysValid
  const precision = propsA.precision ?? DEFAULT_NUMBER_PRECISION
  const embedded = !!propsA.embedded || !!propsA.label
  const contentPadding = propsA.contentPadding

  const propsRef = useRef(propsA)
  propsRef.current = propsA

  const getPrecision = () =>
    propsRef.current.precision ?? DEFAULT_NUMBER_PRECISION

  const inputRef = useRef<HTMLInputElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const valueSlotRef = useRef<HTMLDivElement | null>(null)
  const valueAnchorLayoutRef = useRef<ValueAnchorLayout | null>(null)
  const valueAnchorModeRef = useRef<'right' | 'handle'>('right')
  const [, setLayoutEpoch] = useState(0)
  // While dragging on touch, React must not push new `value` props into the input —
  // that re-sync cancels the active pointer gesture. We freeze the prop and update
  // the DOM directly instead.
  const frozenInputValueRef = useRef<string | null>(null)

  useOnClickOutside(
    inputRef.current,
    () => {
      inputRef.current!.blur()
    },
    stateRef.current.mode === 'editingViaKeyboard',
  )

  const bodyCursorBeforeDrag = useRef<string | null>(null)

  const callbacks = useMemo(() => {
    const inputChange = (e: React.ChangeEvent) => {
      const target = e.target as HTMLInputElement
      const {value} = target
      const curState = stateRef.current as IState_EditingViaKeyboard

      stateRef.current = {...curState, currentEditedValueInString: value}

      const valInFloat = parseFloat(value)
      if (!isFinite(valInFloat) || !isValid(valInFloat)) return

      propsRef.current.temporarilySetValue(
        roundNumberToPrecision(valInFloat, getPrecision()),
      )
    }

    const onBlur = () => {
      if (stateRef.current.mode === 'editingViaKeyboard') {
        commitKeyboardInput()
        stateRef.current = {mode: 'noFocus'}
      }
      if (propsA.onBlur) propsA.onBlur()
    }

    const commitKeyboardInput = () => {
      const curState = stateRef.current as IState_EditingViaKeyboard
      const value = roundNumberToPrecision(
        parseFloat(curState.currentEditedValueInString),
        getPrecision(),
      )

      if (!isFinite(value) || !isValid(value)) {
        propsRef.current.discardTemporaryValue()
      } else {
        if (curState.valueBeforeEditing === value) {
          propsRef.current.discardTemporaryValue()
        } else {
          propsRef.current.permanentlySetValue(value)
        }
      }
    }

    const onInputKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        propsRef.current.discardTemporaryValue()
        stateRef.current = {mode: 'noFocus'}
        inputRef.current!.blur()
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        commitKeyboardInput()
        inputRef.current!.blur()
      }
    }

    const onClick = (e: React.MouseEvent) => {
      if (stateRef.current.mode === 'noFocus') {
        const c = inputRef.current!
        c.focus()
        e.preventDefault()
        e.stopPropagation()
      } else {
        e.stopPropagation()
      }
    }

    const onFocus = () => {
      if (stateRef.current.mode === 'noFocus') {
        transitionToEditingViaKeyboardMode()
      } else if (stateRef.current.mode === 'editingViaKeyboard') {
      }
    }

    const transitionToEditingViaKeyboardMode = () => {
      const {value: curValue, mixed} = propsRef.current
      stateRef.current = {
        mode: 'editingViaKeyboard',
        currentEditedValueInString: mixed ? '' : String(curValue),
        // Any number is a change when they aren't the same
        valueBeforeEditing: mixed ? NaN : curValue,
      }

      setTimeout(() => {
        inputRef.current!.focus()
        inputRef.current!.setSelectionRange(0, 100)
      })
    }

    let trackWidth: number

    const transitionToDraggingMode = (event: MouseEvent) => {
      // They can become the same during the drag, so these are kept
      const {mixed, value} = propsRef.current
      const curValue = mixed ? 0 : value
      const temporarilySet = (v: number) =>
        mixed
          ? mixed.temporarilyOffset(v)
          : propsRef.current.temporarilySetValue(v)
      const permanentlySet = (v: number) =>
        mixed
          ? mixed.permanentlyOffset(v)
          : propsRef.current.permanentlySetValue(v)
      const formatDragged = (v: number) =>
        (mixed && v >= 0 ? '+' : '') + format(v, getPrecision())
      trackWidth =
        toStudioPx(
          containerRef.current?.getBoundingClientRect().width ||
            inputRef.current?.getBoundingClientRect().width ||
            0,
        ) || 1

      frozenInputValueRef.current = formatDragged(curValue)
      inputRef.current?.blur()
      if (inputRef.current) {
        inputRef.current.readOnly = true
      }

      stateRef.current = {
        mode: 'dragging',
        isOffset: !!mixed,
      }

      let valueBeforeDragging = curValue
      let valueDuringDragging = curValue
      // Absolute X→value mapping needs a finite span. Open-ended ranges
      // (e.g. [0, Infinity]) fall back to relative nudge + clamp.
      const hasBoundedRange =
        !mixed && isBoundedNumberRange(propsRef.current.range)

      const valueFromClientX = (clientX: number) => {
        const range = propsRef.current.range!
        const el = containerRef.current
        if (!el) return propsRef.current.value
        const rect = el.getBoundingClientRect()
        const ratio =
          rect.width <= 0 ? 0 : clamp((clientX - rect.left) / rect.width, 0, 1)
        return roundNumberToPrecision(
          range[0] + ratio * (range[1] - range[0]),
          getPrecision(),
        )
      }

      if (hasBoundedRange) {
        valueDuringDragging = valueFromClientX(event.clientX)
        valueBeforeDragging = valueDuringDragging
        frozenInputValueRef.current = formatDragged(valueDuringDragging)
        if (inputRef.current) {
          inputRef.current.value = frozenInputValueRef.current
        }
        temporarilySet(valueDuringDragging)
      }

      bodyCursorBeforeDrag.current = document.body.style.cursor

      const updateDragDisplay = (nextValue: number) => {
        const formatted = formatDragged(nextValue)
        frozenInputValueRef.current = formatted
        if (inputRef.current) {
          inputRef.current.value = formatted
        }
      }

      return {
        onDrag(_dx: number, _dy: number, e: MouseEvent, mx: number) {
          if (hasBoundedRange) {
            valueDuringDragging = valueFromClientX(e.clientX)
          } else {
            // Use `mx` so reversing direction after overshooting recovers quickly.
            const deltaX =
              (e.altKey ? mx / 10 : mx) * getSetting('numberDragSpeed')
            let newValue =
              valueDuringDragging +
              propsA.nudge({
                deltaX,
                deltaFraction: deltaX / trackWidth,
                magnitude: 1,
              })
            const range = propsRef.current.range
            // Mixed values are each kept in range on their own
            if (range && !mixed) {
              newValue = clamp(newValue, range[0], range[1])
            }
            valueDuringDragging = roundNumberToPrecision(
              newValue,
              getPrecision(),
            )
          }

          updateDragDisplay(valueDuringDragging)
          temporarilySet(valueDuringDragging)
        },
        onDragEnd(happened: boolean) {
          frozenInputValueRef.current = null
          if (inputRef.current) {
            inputRef.current.readOnly = false
          }

          if (!happened) {
            if (hasBoundedRange) {
              permanentlySet(valueDuringDragging)
            } else {
              propsRef.current.discardTemporaryValue()
            }
            stateRef.current = {mode: 'noFocus'}
          } else {
            if (valueBeforeDragging === valueDuringDragging) {
              propsRef.current.discardTemporaryValue()
            } else {
              permanentlySet(valueDuringDragging)
            }
            stateRef.current = {mode: 'noFocus'}
          }
        },
        onClick() {
          // Bounded-range chips: click-anywhere only scrubs / sets value — edit
          // is reserved for clicks on the value itself (ValueSlot above the drag surface).
          if (hasBoundedRange) return
          inputRef.current!.focus()
          inputRef.current!.setSelectionRange(0, 100)
        },
      }
    }

    return {
      inputChange,
      onBlur,
      transitionToDraggingMode,
      onInputKeyDown,
      onClick,
      onFocus,
    }
  }, [])

  // Call onBlur on unmount. Because technically it _is_ a blur, but also, otherwise edits wouldn't be committed.
  useEffect(() => {
    return () => {
      callbacks.onBlur()
    }
  }, [])

  let value =
    frozenInputValueRef.current != null
      ? frozenInputValueRef.current
      : stateRef.current.mode !== 'editingViaKeyboard'
        ? format(propsA.value, precision)
        : stateRef.current.currentEditedValueInString

  if (typeof value === 'number' && isNaN(value)) {
    value = 'NaN'
  }

  const valueStr = String(value)
  const valueCh = Math.max(3, valueStr.length || MIXED.length)

  const _refs = [inputRef]
  if (propsA.inputRef) _refs.push(propsA.inputRef)

  const isEditing = stateRef.current.mode === 'editingViaKeyboard'
  const isMixed = !!propsA.mixed && stateRef.current.mode === 'noFocus'
  const isMixedAndUntouched =
    stateRef.current.mode === 'editingViaKeyboard' &&
    valueStr === '' &&
    isNaN(stateRef.current.valueBeforeEditing)
  const valueIsValid =
    !isEditing ||
    isMixedAndUntouched ||
    (() => {
      const n = parseFloat(valueStr)
      return isFinite(n) && isValid(n)
    })()

  const theInput = (
    <input
      key="input"
      type="text"
      id={propsA.id}
      className={styles.input}
      data-editing={isEditing ? '' : undefined}
      data-invalid={isEditing && !valueIsValid ? '' : undefined}
      onChange={callbacks.inputChange}
      value={value}
      placeholder={isMixedAndUntouched ? MIXED : undefined}
      onBlur={callbacks.onBlur}
      onKeyDown={callbacks.onInputKeyDown}
      onClick={callbacks.onClick}
      onFocus={callbacks.onFocus}
      ref={mergeRefs(_refs)}
      onMouseDown={(e: React.MouseEvent) => {
        e.stopPropagation()
      }}
      onPointerDown={(e: React.PointerEvent) => {
        // Stop the drag surface under us from claiming this gesture so a
        // click on the value can focus/edit (especially for ranged chips).
        e.stopPropagation()
      }}
      onDoubleClick={(e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      autoFocus={propsA.autoFocus}
      style={{['--value-ch' as string]: valueCh} as React.CSSProperties}
    />
  )

  const {range} = propsA
  const isOffsetting =
    stateRef.current.mode === 'dragging' && stateRef.current.isOffset
  const hasBoundedRange =
    isBoundedNumberRange(range) &&
    !isMixed &&
    !isMixedAndUntouched &&
    !isOffsetting
  const isDraggingValue = frozenInputValueRef.current != null
  const num = isDraggingValue ? propsA.value : parseFloat(value)

  const percentage = hasBoundedRange
    ? clamp((num - range[0]) / (range[1] - range[0] || 1), 0, 1)
    : 0

  useLayoutEffect(() => {
    if (!hasBoundedRange) {
      valueAnchorLayoutRef.current = null
      valueAnchorModeRef.current = 'right'
      return
    }

    const container = containerRef.current
    const content = contentRef.current
    const valueSlot = valueSlotRef.current
    if (!container || !content || !valueSlot) {
      return
    }

    const measure = () => {
      const containerRect = getStudioRect(container)
      const contentRect = getStudioRect(content)
      const labelEl = content.querySelector('[data-number-label]')
      const next: ValueAnchorLayout = {
        containerWidth: containerRect.width,
        contentPadLeft: contentRect.left - containerRect.left,
        contentPadRight: containerRect.right - contentRect.right,
        valueWidth: valueSlot.offsetWidth,
        labelRight: labelEl
          ? getStudioRect(labelEl).right - contentRect.left
          : 0,
      }
      const prev = valueAnchorLayoutRef.current
      if (prev && valueAnchorLayoutsEqual(prev, next)) {
        return
      }
      valueAnchorLayoutRef.current = next
      setLayoutEpoch((n) => n + 1)
    }

    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(container)
    ro.observe(valueSlot)
    return () => ro.disconnect()
  }, [hasBoundedRange, contentPadding, propsA.label])

  const valueAnchorLayout = valueAnchorLayoutRef.current
  const valueAnchor =
    hasBoundedRange && valueAnchorLayout && valueAnchorLayout.valueWidth > 0
      ? updateValueAnchorMode(valueAnchorModeRef, percentage, valueAnchorLayout)
      : 'right'

  const valueFollowsHandle = valueAnchor === 'handle'
  const valueSlotStyle: React.CSSProperties | undefined =
    valueFollowsHandle && valueAnchorLayout
      ? {left: valueLeftPxBesideHandle(percentage, valueAnchorLayout)}
      : undefined

  const [dragNode, setDragNode] = useState<HTMLDivElement | null>(null)
  useDrag(dragNode, {
    debugName: 'form/BasicNumberInput',
    onDragStart: callbacks.transitionToDraggingMode,
    lockCSSCursorTo: 'ew-resize',
    // No pointer lock: it triggers Chrome's "press Esc to show your cursor"
    // banner and can report spurious movement when the lock engages.
    shouldPointerLock: false,
    disabled: stateRef.current.mode === 'editingViaKeyboard',
  })

  return (
    <div
      ref={containerRef}
      className={cx(styles.root, propsA.className)}
      data-mode={stateRef.current.mode}
      data-embedded={embedded ? '' : undefined}
      data-range={hasBoundedRange ? '' : undefined}
      style={
        hasBoundedRange
          ? ({['--percentage' as string]: percentage} as React.CSSProperties)
          : undefined
      }
    >
      {hasBoundedRange && percentage > 0 ? (
        <div className={styles.fill} />
      ) : null}
      {!isEditing ? (
        <div className={styles.dragSurface} ref={setDragNode} />
      ) : null}
      <div
        className={styles.content}
        ref={contentRef}
        style={contentPadding != null ? {padding: contentPadding} : undefined}
      >
        <div className={styles.textRow}>
          {propsA.label ? (
            <div className={styles.label} data-number-label="">
              {propsA.label}
            </div>
          ) : null}
          <div
            className={styles.value}
            ref={valueSlotRef}
            data-follow={valueFollowsHandle ? '' : undefined}
            style={valueSlotStyle}
          >
            {!isEditing ? (
              <span
                className={styles.valueText}
                data-number-value=""
                data-mixed={isMixed ? '' : undefined}
              >
                {isMixed
                  ? MIXED
                  : isOffsetting
                    ? `${value}${propsA.suffix ?? ''}`
                    : propsA.suffix
                      ? // Editing shows every decimal; x, y and z have no room for them.
                        `${roundNumberToPrecision(Number(value), 2)}${propsA.suffix}`
                      : value}
              </span>
            ) : null}
            {theInput}
          </div>
          {propsA.unit && !embedded ? (
            <span className={styles.unit}>{propsA.unit}</span>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function format(v: number, precision: number): string {
  return isNaN(v)
    ? 'NaN'
    : isInteger(v)
      ? v.toFixed(0)
      : roundNumberToPrecision(v, precision).toString()
}

export default BasicNumberInput
