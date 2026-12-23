import type {MutableRefObject} from 'react'
import {useEffect} from 'react'
import React, {useMemo, useRef} from 'react'
import {mergeRefs} from 'react-merge-refs'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import styles from './BasicStringInput.module.css'
import {MIXED} from './BasicNumberInput'
import useOnClickOutside from '@unseenco/backstage/studio/uiComponents/useOnClickOutside'

type IState_NoFocus = {
  mode: 'noFocus'
}

type IState_EditingViaKeyboard = {
  mode: 'editingViaKeyboard'
  currentEditedValueInString: string
  /** `undefined` for several values: any text that's typed is a change. */
  valueBeforeEditing: string | undefined
  hasTyped: boolean
}

type IState = IState_NoFocus | IState_EditingViaKeyboard

const alwaysValid = (v: string) => true

const BasicStringInput: React.FC<{
  value: string
  temporarilySetValue: (v: string) => void
  discardTemporaryValue: () => void
  permanentlySetValue: (v: string) => void
  className?: string
  isValid?: (v: string) => boolean
  inputRef?: MutableRefObject<HTMLInputElement | null>
  /**
   * Called when the user hits Enter. One of the *SetValue() callbacks will be called
   * before this, so use this for UI purposes such as closing a popover.
   */
  onBlur?: () => void
  autoFocus?: boolean
  /**
   * When true, the field sizes to its text (ch units) and the focus underline
   * spans only that width — used for the color hex editor.
   */
  fitContent?: boolean
  /**
   * `embedded` (default) is only the value of a Details chip, right-aligned.
   * `field` is a standalone field (background, ring, accent focus ring) for
   * popovers and forms.
   */
  variant?: 'embedded' | 'field'
  /** The input's id, for a `FieldLabel`'s `htmlFor`. */
  id?: string
  /**
   * The input edits several values that aren't the same: it's empty, says
   * "Mixed", and what's typed sets them all.
   */
  mixed?: boolean
  'aria-label'?: string
}> = (props) => {
  const [stateRef] = useRefAndState<IState>({mode: 'noFocus'})
  const isValid = props.isValid ?? alwaysValid

  const propsRef = useRef(props)
  propsRef.current = props

  const inputRef = useRef<HTMLInputElement | null>(null)

  useOnClickOutside(
    inputRef.current,
    () => {
      inputRef.current!.blur()
    },
    stateRef.current.mode === 'editingViaKeyboard',
  )

  const callbacks = useMemo(() => {
    const inputChange = (e: React.ChangeEvent) => {
      const target = e.target as HTMLInputElement
      const {value} = target
      const curState = stateRef.current as IState_EditingViaKeyboard

      stateRef.current = {
        ...curState,
        currentEditedValueInString: value,
        hasTyped: true,
      }

      if (!isValid(value)) return

      propsRef.current.temporarilySetValue(value)
    }

    const onBlur = () => {
      if (stateRef.current.mode === 'editingViaKeyboard') {
        commitKeyboardInput()
        stateRef.current = {mode: 'noFocus'}
      }
      propsRef.current.onBlur?.()
    }

    const commitKeyboardInput = () => {
      const curState = stateRef.current as IState_EditingViaKeyboard
      const value = curState.currentEditedValueInString

      if (!isValid(value)) {
        propsRef.current.discardTemporaryValue()
      } else {
        if (!curState.hasTyped || curState.valueBeforeEditing === value) {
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
      const {mixed, value} = propsRef.current
      stateRef.current = {
        mode: 'editingViaKeyboard',
        currentEditedValueInString: mixed ? '' : String(value),
        valueBeforeEditing: mixed ? undefined : value,
        hasTyped: false,
      }

      setTimeout(() => {
        // The field may have unmounted meanwhile (its popover closed).
        inputRef.current?.focus()
      })
    }

    return {
      inputChange,
      onBlur,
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
    stateRef.current.mode !== 'editingViaKeyboard'
      ? props.mixed
        ? ''
        : format(props.value)
      : stateRef.current.currentEditedValueInString

  const _refs = [inputRef]
  if (props.inputRef) _refs.push(props.inputRef)

  const length = value.length || (props.mixed ? MIXED.length : 1)

  const theInput = (
    <input
      key="input"
      type="text"
      id={props.id}
      aria-label={props['aria-label']}
      className={cx(styles.input, props.className)}
      data-variant={props.variant === 'field' ? 'field' : undefined}
      data-fit={props.fitContent ? '' : undefined}
      data-invalid={
        !isValid(value) && !(props.mixed && value === '') ? '' : undefined
      }
      style={
        props.fitContent
          ? ({
              ['--char-count' as string]: length,
            } as React.CSSProperties)
          : undefined
      }
      size={length}
      placeholder={props.mixed ? MIXED : undefined}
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
      onDoubleClick={(e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      autoFocus={props.autoFocus}
    />
  )

  return theInput
}

function format(v: string): string {
  return v
}

export default BasicStringInput
