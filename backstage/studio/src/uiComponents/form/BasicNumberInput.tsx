import {clamp, isInteger} from 'lodash-es'
import type {MutableRefObject} from 'react'
import {useEffect, useLayoutEffect} from 'react'
import {useState} from 'react'
import React, {useMemo, useRef} from 'react'
import styled from 'styled-components'
import {mergeRefs} from 'react-merge-refs'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import useOnClickOutside from '@unseenco/backstage/studio/uiComponents/useOnClickOutside'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import {
  DEFAULT_NUMBER_PRECISION,
  roundNumberToPrecision,
} from '@unseenco/backstage-shared/propTypes/numberPrecision'

const Container = styled.div<{
  $embedded: boolean
  $hasRange: boolean
}>`
  height: 100%;
  width: 100%;
  min-height: var(--studio-row-height, 36px);
  position: relative;
  z-index: 0;
  box-sizing: border-box;
  display: flex;
  align-items: stretch;
  border-radius: var(--studio-legacy-radius, 4px);
  overflow: hidden;
  background: ${(p) =>
    p.$embedded
      ? 'transparent'
      : p.$hasRange
      ? 'var(--studio-surface)'
      : 'transparent'};
  /* Embedded rows live inside a chip — no extra chrome. Standalone ranged
     inputs use outline so hover doesn’t shrink the fixed row height. */
  border: none;
  outline: ${(p) =>
    p.$embedded || !p.$hasRange ? 'none' : '1px solid transparent'};
  outline-offset: -1px;
  transition: background 150ms ease, outline-color 150ms ease;

  &:hover,
  &.dragging,
  &.editingViaKeyboard {
    background: ${(p) =>
      p.$embedded
        ? 'transparent'
        : p.$hasRange
        ? 'var(--studio-surface-hover)'
        : 'transparent'};
    outline-color: ${(p) =>
      p.$embedded || !p.$hasRange
        ? 'transparent'
        : 'var(--studio-border-hover)'};
  }
`

const FillIndicator = styled.div`
  position: absolute;
  inset: 0 auto 0 0;
  width: calc(var(--percentage) * 100%);
  background: var(--studio-surface-fill);
  z-index: 0;
  pointer-events: none;
  border-radius: var(--studio-legacy-radius, 4px) 0 0
    var(--studio-legacy-radius, 4px);
`

const Hashmarks = styled.div<{
  $visible: boolean
}>`
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  opacity: ${(p) => (p.$visible ? 0.7 : 0)};
  transition: opacity 120ms ease;
  background-image: repeating-linear-gradient(
    to right,
    transparent,
    transparent calc(10% - 1px),
    rgba(255, 255, 255, 0.42) calc(10% - 1px),
    rgba(255, 255, 255, 0.42) 10%
  );
  mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    transparent 38%,
    #000 46%,
    #000 54%,
    transparent 62%,
    transparent 100%
  );
`

const Handle = styled.div<{
  $visible: boolean
}>`
  position: absolute;
  top: 50%;
  left: calc(var(--percentage) * 100%);
  width: 3px;
  height: 18px;
  margin-top: -9px;
  margin-left: -1.5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
  z-index: 2;
  pointer-events: none;
  opacity: ${(p) => (p.$visible ? 1 : 0)};
  transition: opacity 120ms ease;
`

/** Full-chip drag hit target (sits under the value when editing). */
const DragSurface = styled.div`
  position: absolute;
  inset: 0;
  z-index: 4;
  touch-action: none;
  cursor: ew-resize;
`

const Content = styled.div<{
  $padding: string
}>`
  position: relative;
  z-index: 5;
  display: flex;
  align-items: center;
  width: 100%;
  height: 100%;
  min-height: inherit;
  padding: ${(p) => p.$padding};
  box-sizing: border-box;
  pointer-events: none;
`

const TextRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
`

const LabelText = styled.div`
  /* Labels keep full natural width; only the value may shrink. */
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 500;
  line-height: 16px;
  color: var(--studio-text-label);
  white-space: nowrap;
  pointer-events: none;
`

const ValueSlot = styled.div<{
  $followHandle: boolean
}>`
  margin-left: ${(p) => (p.$followHandle ? '0' : 'auto')};
  /* Hug the digits only — empty chip space must hit DragSurface for scrubbing. */
  flex: 0 0 auto;
  position: ${(p) => (p.$followHandle ? 'absolute' : 'relative')};
  display: flex;
  align-items: center;
  height: 16px;
  ${(p) =>
    p.$followHandle
      ? `
    top: 0;
    bottom: 0;
    margin-top: auto;
    margin-bottom: auto;
  `
      : ''}
  /* Always receive hits so only the value (not the whole chip) enters edit. */
  pointer-events: auto;
  cursor: text;
`

/** Idle value: plain text so it shares metrics with the label (no <input> quirks). */
const ValueText = styled.span`
  font-family: var(--studio-font-mono);
  font-size: 13px;
  font-weight: 500;
  line-height: 16px;
  color: var(--studio-text-value);
  display: block;
  text-align: right;
  min-width: 3ch;
  pointer-events: none;
  user-select: none;
`

const Input = styled.input<{
  $isEditing: boolean
  $invalid: boolean
}>`
  background: transparent;
  border: none;
  /* Underline via background so it does not change the 16px text box height. */
  background-image: linear-gradient(
    ${(p) =>
      p.$invalid
        ? '#e25555'
        : p.$isEditing
        ? 'var(--studio-focus-ring)'
        : 'transparent'},
    ${(p) =>
      p.$invalid
        ? '#e25555'
        : p.$isEditing
        ? 'var(--studio-focus-ring)'
        : 'transparent'}
  );
  background-size: 100% 1px;
  background-position: left 0 bottom 0;
  background-repeat: no-repeat;
  border-radius: 0;
  color: var(--studio-text-value);
  margin: 0;
  padding: 0;
  font-family: var(--studio-font-mono);
  font-size: 13px;
  font-weight: 500;
  outline: none;
  cursor: text;
  text-align: right;
  width: calc(var(--value-ch, 4) * 1ch);
  min-width: 3ch;
  height: 16px;
  line-height: 16px;
  touch-action: none;
  box-sizing: border-box;

  /* Keep the input in-flow for focus/measure, hide glyphs while idle. */
  ${(p) =>
    p.$isEditing
      ? ''
      : `
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
    min-width: 0;
  `}

  &:focus {
    cursor: text;
  }
`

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
}

type IState = IState_NoFocus | IState_EditingViaKeyboard | IState_Dragging

const alwaysValid = (v: number) => true

/** Absolute scrub / fill chrome only work when both ends are finite. */
function isBoundedNumberRange(
  range: [number, number] | undefined,
): range is [number, number] {
  return !!range && Number.isFinite(range[0]) && Number.isFinite(range[1])
}

const HANDLE_HALF_WIDTH_PX = 1.5
/** Gap between handle edge and where the value would sit when right-anchored. */
const VALUE_ANCHOR_GAP_PX = 10
/** Extra travel before flipping back to right anchor (avoids flicker at the threshold). */
const VALUE_ANCHOR_HYSTERESIS_PX = 8

type ValueAnchorLayout = {
  containerWidth: number
  contentPadLeft: number
  contentPadRight: number
  valueWidth: number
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
    a.valueWidth === b.valueWidth
  )
}

/** Hysteresis mode for value placement; updated during render when percentage changes. */
function updateValueAnchorMode(
  modeRef: MutableRefObject<'right' | 'handle'>,
  percentage: number,
  layout: ValueAnchorLayout,
): 'right' | 'handle' {
  const handleCenterX = percentage * layout.containerWidth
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
  /** Inner TextRow padding; default `0 10px` (details pane). Pass `0` when the parent chip already insets horizontally. */
  contentPadding?: string
}> = (propsA) => {
  const [stateRef] = useRefAndState<IState>({mode: 'noFocus'})
  const [isHot, setIsHot] = useState(false)
  const isValid = propsA.isValid ?? alwaysValid
  const precision = propsA.precision ?? DEFAULT_NUMBER_PRECISION
  const embedded = !!propsA.embedded || !!propsA.label
  const contentPadding = propsA.contentPadding ?? '0 10px'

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
      const curValue = propsRef.current.value
      stateRef.current = {
        mode: 'editingViaKeyboard',
        currentEditedValueInString: String(curValue),
        valueBeforeEditing: curValue,
      }

      setTimeout(() => {
        inputRef.current!.focus()
        inputRef.current!.setSelectionRange(0, 100)
      })
    }

    let trackWidth: number

    const transitionToDraggingMode = (event: MouseEvent) => {
      const curValue = propsRef.current.value
      trackWidth =
        containerRef.current?.getBoundingClientRect().width ||
        inputRef.current?.getBoundingClientRect().width ||
        1

      frozenInputValueRef.current = format(curValue, getPrecision())
      inputRef.current?.blur()
      if (inputRef.current) {
        inputRef.current.readOnly = true
      }

      stateRef.current = {
        mode: 'dragging',
      }

      let valueBeforeDragging = curValue
      let valueDuringDragging = curValue
      // Absolute X→value mapping needs a finite span. Open-ended ranges
      // (e.g. [0, Infinity]) fall back to relative nudge + clamp.
      const hasBoundedRange = isBoundedNumberRange(propsRef.current.range)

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
        frozenInputValueRef.current = format(
          valueDuringDragging,
          getPrecision(),
        )
        if (inputRef.current) {
          inputRef.current.value = frozenInputValueRef.current
        }
        propsRef.current.temporarilySetValue(valueDuringDragging)
      }

      bodyCursorBeforeDrag.current = document.body.style.cursor

      const updateDragDisplay = (nextValue: number) => {
        const formatted = format(nextValue, getPrecision())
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
            const deltaX = e.altKey ? mx / 10 : mx
            let newValue =
              valueDuringDragging +
              propsA.nudge({
                deltaX,
                deltaFraction: deltaX / trackWidth,
                magnitude: 1,
              })
            const range = propsRef.current.range
            if (range) {
              newValue = clamp(newValue, range[0], range[1])
            }
            valueDuringDragging = roundNumberToPrecision(
              newValue,
              getPrecision(),
            )
          }

          updateDragDisplay(valueDuringDragging)
          propsRef.current.temporarilySetValue(valueDuringDragging)
        },
        onDragEnd(happened: boolean) {
          frozenInputValueRef.current = null
          if (inputRef.current) {
            inputRef.current.readOnly = false
          }

          if (!happened) {
            if (hasBoundedRange) {
              propsRef.current.permanentlySetValue(valueDuringDragging)
            } else {
              propsRef.current.discardTemporaryValue()
            }
            stateRef.current = {mode: 'noFocus'}
          } else {
            if (valueBeforeDragging === valueDuringDragging) {
              propsRef.current.discardTemporaryValue()
            } else {
              propsRef.current.permanentlySetValue(valueDuringDragging)
            }
            stateRef.current = {mode: 'noFocus'}
          }
        },
        onClick() {
          // Bounded-range chips: click-anywhere only scrubs / sets value — edit
          // is reserved for clicks on the value itself (ValueSlot above the drag surface).
          if (isBoundedNumberRange(propsRef.current.range)) return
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
  const valueCh = Math.max(3, valueStr.length)

  const _refs = [inputRef]
  if (propsA.inputRef) _refs.push(propsA.inputRef)

  const isEditing = stateRef.current.mode === 'editingViaKeyboard'
  const valueIsValid =
    !isEditing ||
    (() => {
      const n = parseFloat(valueStr)
      return isFinite(n) && isValid(n)
    })()

  const theInput = (
    <Input
      key="input"
      type="text"
      $isEditing={isEditing}
      $invalid={isEditing && !valueIsValid}
      onChange={callbacks.inputChange}
      value={value}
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
  const hasBoundedRange = isBoundedNumberRange(range)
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
      const containerRect = container.getBoundingClientRect()
      const contentRect = content.getBoundingClientRect()
      const next: ValueAnchorLayout = {
        containerWidth: containerRect.width,
        contentPadLeft: contentRect.left - containerRect.left,
        contentPadRight: containerRect.right - contentRect.right,
        valueWidth: valueSlot.offsetWidth,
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

  const showChrome =
    isHot ||
    stateRef.current.mode === 'dragging' ||
    stateRef.current.mode === 'editingViaKeyboard'

  const [dragNode, setDragNode] = useState<HTMLDivElement | null>(null)
  useDrag(dragNode, {
    debugName: 'form/BasicNumberInput',
    onDragStart: callbacks.transitionToDraggingMode,
    lockCSSCursorTo: 'ew-resize',
    // Pointer-lock relative scrub for unbounded / open-ended ranges.
    shouldPointerLock: !hasBoundedRange,
    disabled: stateRef.current.mode === 'editingViaKeyboard',
  })

  return (
    <Container
      ref={containerRef}
      className={(propsA.className ?? '') + ' ' + stateRef.current.mode}
      $embedded={embedded}
      $hasRange={hasBoundedRange}
      onMouseEnter={() => setIsHot(true)}
      onMouseLeave={() => setIsHot(false)}
      style={
        hasBoundedRange
          ? ({['--percentage' as string]: percentage} as React.CSSProperties)
          : undefined
      }
    >
      {hasBoundedRange ? <FillIndicator /> : null}
      {hasBoundedRange ? <Hashmarks $visible={showChrome} /> : null}
      {hasBoundedRange ? <Handle $visible={showChrome} /> : null}
      {!isEditing ? <DragSurface ref={setDragNode} /> : null}
      <Content ref={contentRef} $padding={contentPadding}>
        <TextRow>
          {propsA.label ? <LabelText>{propsA.label}</LabelText> : null}
          <ValueSlot
            ref={valueSlotRef}
            $followHandle={valueFollowsHandle}
            style={valueSlotStyle}
          >
            {!isEditing ? <ValueText>{value}</ValueText> : null}
            {theInput}
          </ValueSlot>
        </TextRow>
      </Content>
    </Container>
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
