import {toStudioPx} from '@unseenco/backstage/studio/styles/studioScale'
import type {KeyboardEvent} from 'react'
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import fuzzy from 'fuzzy'
import {usePrism, useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import CurveSegmentEditor from './CurveSegmentEditor'
import EasingOption from './EasingOption'
import EasingSettings from './EasingSettings'
import EasePresetNameField from './EasePresetNameField'
import {
  EasePresetDeleteDialog,
  EasePresetMenu,
  EasePresetPasteDialog,
} from './EasePresetDialogs'
import type {
  CubicBezierHandles,
  Easing,
  EasingPreset,
  EasingType,
} from './shared'
import {
  EASING_PRESETS,
  areEasingsSimilar,
  easingFromText,
  roundEasing,
  staysInRange,
  textOfEasing,
  typeOfEasing,
} from './shared'
import {
  BUILT_IN_EASES,
  easePresets,
} from '@unseenco/backstage/studio/easing/easePresets'
import type {
  Ease,
  EasePreset,
} from '@unseenco/backstage/studio/easing/easePresets'
import {
  canSaveEasePresets,
  renameEasePreset,
  saveEasePreset,
} from '@unseenco/backstage/studio/easing/editEasePresets'
import {notify} from '@unseenco/backstage/studio/notify'
import {Plus} from '@unseenco/backstage/studio/uiComponents/icons'
import {useKeepParentPopoverOpen} from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import styles from './CurveEditorPopover.module.css'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import {
  IconButton,
  PopoverHead,
  PopoverBody,
  SearchInput,
  SegmentedControl,
  Tooltip,
} from '@unseenco/backstage/studio/primitives'
import useRefAndState from '@unseenco/backstage/studio/utils/useRefAndState'
import {useUIOptionGrid, Outcome} from './useUIOptionGrid'

const PRESET_COLUMNS = 4
const PRESET_SIZE = 58

const APPROX_TOOLTIP_HEIGHT = 25

const CANVAS_MIN_HEIGHT = 100
const CANVAS_MAX_HEIGHT = 400
const CANVAS_DEFAULT_HEIGHT = 140

const clampCanvasHeight = (h: number) =>
  Math.min(CANVAS_MAX_HEIGHT, Math.max(CANVAS_MIN_HEIGHT, Math.round(h)))

/**
 * Tracking for what kinds of events are allowed to change the input's value.
 */
enum TextInputMode {
  /**
   * Initial mode, don't try to override the value.
   */
  init,
  /**
   * In `user` mode, the text input field does not update when the curve
   * changes so that the user's search is preserved.
   */
  user,
  /**
   * In `auto` mode, the text input field is continually updated to
   * reflect the state of the curve.
   */
  auto,
  multipleValues,
}

const EASING_TYPES: Array<{value: EasingType; label: string}> = [
  {value: 'curve', label: 'Curve'},
  {value: 'spring', label: 'Spring'},
  {value: 'bounce', label: 'Bounce'},
  {value: 'hold', label: 'Hold'},
]

/** A preset in the grid. The project's own ones have a `source`. */
type PresetItem = EasingPreset & {id: string; preset?: EasePreset}

const BUILT_IN_ITEMS = EASING_PRESETS.map((p): PresetItem => ({
  ...p,
  id: `built-in/${p.label}`,
}))

/** Whether text looks for a preset, and isn't an easing being typed. */
const isQuery = (text: string) =>
  /[a-z]/i.test(text) &&
  !/^\s*(cubic-bezier|spring|bounce)\s*\(/i.test(text) &&
  easingFromText(text) === null

type IEasingEditorProps = {
  /** "Easing" when left out. */
  title?: string
  /** What is being eased, in sequence time. */
  range: [from: number, to: number]
  /** Of `range`. Seconds when left out. */
  unit?: string
  easing: Easing
  /** What "Curve" goes back to while `easing` isn't one. `easing` when left out. */
  curve?: CubicBezierHandles
  /** Easings of the other things being edited, drawn behind. */
  otherEasings?: Easing[]
  /** The things being edited don't share one easing. */
  hasMultipleValues?: boolean
  /**
   * Only offers curves that stay between 0 and 1, for something that can't go past its
   * start or end, or stand still.
   */
  curvesInRangeOnly?: boolean
  /** Sets the easing. The editor commits or discards it. */
  applyEasing: (easing: Easing) => CommitOrDiscard
  /**
   * Called when user hits enter/escape
   */
  onRequestClose: (reason: string) => void
}

/** The content of an easing popover: presets, search and the curve itself. */
const EasingEditor: React.FC<IEasingEditorProps> = ({
  title = 'Easing',
  range,
  unit = 's',
  easing,
  curve,
  otherEasings = [],
  hasMultipleValues = false,
  curvesInRangeOnly = false,
  applyEasing,
  onRequestClose,
}) => {
  ////// `tempTransaction` //////
  /*
   * `tempTransaction` is used for all edits in this popover. The transaction
   * is discared if the user presses escape, otherwise it is committed when the
   * popover closes.
   */
  const tempTransaction = useRef<CommitOrDiscard | null>(null)
  // Set while `tempTransaction` holds a preset that is only hovered.
  const endPreview = useRef<(() => void) | null>(null)
  // Escape was pressed: nothing may be written or committed any more.
  const isCancelled = useRef(false)
  useEffect(() => {
    // Clean-up function, called when this React component unmounts.
    // When it unmounts, we want to commit edits that are outstanding
    return () => {
      endPreview.current?.()
      tempTransaction.current?.commit()
    }
  }, [tempTransaction])
  const cancel = () => {
    isCancelled.current = true
    endPreview.current = null
    discardTempValue(tempTransaction)
    onRequestClose('key Escape')
  }

  ////// Resizable curve canvas //////
  // Persisted with the rest of Studio's UI state; `dragHeight` is the live
  // value while the handle is being dragged.
  const persistedHeight = useVal(
    getStudio().atomP.historic.panels.sequenceEditor.easingCanvasHeight,
  )
  const [dragHeight, setCanvasHeight] = useState<number | null>(null)
  const canvasHeight =
    dragHeight ??
    (persistedHeight === undefined
      ? CANVAS_DEFAULT_HEIGHT
      : clampCanvasHeight(persistedHeight))
  const canvasHeightRef = useRef(canvasHeight)
  canvasHeightRef.current = canvasHeight
  const onResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const handle = e.currentTarget
    handle.setPointerCapture(e.pointerId)
    const startY = e.clientY
    const startHeight = canvasHeightRef.current
    const onMove = (ev: PointerEvent) =>
      setCanvasHeight(
        clampCanvasHeight(startHeight + toStudioPx(ev.clientY - startY)),
      )
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onEnd)
      handle.removeEventListener('pointercancel', onEnd)
      const height = canvasHeightRef.current
      getStudio().transaction(({stateEditors}) => {
        stateEditors.studio.historic.panels.sequenceEditor.setEasingCanvasHeight(
          {height},
        )
      })
      setCanvasHeight(null)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onEnd)
    handle.addEventListener('pointercancel', onEnd)
  }

  const setTempValue = (newEasing: Easing) => {
    endPreview.current = null
    discardTempValue(tempTransaction)
    tempTransaction.current = applyEasing(newEasing)
  }

  ////// Text input data and reactivity //////
  const inputRef = useRef<HTMLInputElement>(null)

  // Select the easing string on popover open for quick copy&paste
  useLayoutEffect(() => {
    inputRef.current?.select()
    inputRef.current?.focus()
  }, [inputRef.current])

  // A right-click menu that opened the popover takes the focus back when it goes.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.select()
      inputRef.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const [inputValue, setInputValue] = useState<string>(textOfEasing(easing))
  // What the presets are filtered by, once the user types something that isn't an easing.
  const [query, setQuery] = useState('')

  const onInputChange = (e?: React.ChangeEvent<HTMLInputElement>) => {
    if (e === undefined) return
    setTextInputMode(TextInputMode.user)
    setInputValue(e.target.value)

    const typed = easingFromText(e.target.value)
    const newQuery = isQuery(e.target.value) ? e.target.value.trim() : ''
    setQuery(newQuery)
    if (typed && isAllowed(typed)) setEdit(typed)
    // The first result was applied; it goes with the search.
    else if (query && !newQuery) setEdit(null)
  }
  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    setTextInputMode(TextInputMode.user)
    // Prevent scrolling on arrow key press
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') e.preventDefault()

    if (e.key === 'ArrowDown') {
      grid.focusFirstItem()
      if (displayed[0]) optionRef(displayed[0].id).current?.focus()
    } else if (e.key === 'Escape') {
      cancel()
    } else if (e.key === 'Enter') {
      onRequestClose('key Enter')
    }
  }

  const [textInputMode, setTextInputMode] = useState<TextInputMode>(
    TextInputMode.init,
  )
  useEffect(() => {
    if (textInputMode === TextInputMode.auto) {
      setInputValue(textOfEasing(easing))
    } else if (textInputMode === TextInputMode.multipleValues) {
      if (inputValue !== '') setInputValue('')
    }
  }, [[easing, ...otherEasings].map(textOfEasing).join('|')])

  // `edit` keeps track of the current edited state of the curve.
  // `null` until it is edited.
  const [edit, setEdit] = useState<Easing | null>(null)
  // `preview` is used when hovering over a curve to preview it.
  const [preview, setPreview] = useState<Easing | null>(null)

  // When `preview` or `edit` change, use the `tempTransaction` to change the
  // curve in Theate's data.
  useEffect(() => {
    if (
      !isCancelled.current &&
      textInputMode !== TextInputMode.init &&
      textInputMode !== TextInputMode.multipleValues
    ) {
      const applyEdit = () => {
        // Writing the unchanged curve would turn a hold into a curve.
        if (edit !== null) setTempValue(edit)
        else discardTempValue(tempTransaction)
      }
      if (preview === null) {
        endPreview.current = null
        applyEdit()
      } else {
        setTempValue(preview)
        endPreview.current = applyEdit
      }
    }
  }, [preview, edit, textInputMode])

  // The easing without the preset that is only hovered, so that the controls stay put.
  const original = useRef(easing)
  if (tempTransaction.current === null) original.current = easing
  const settled = edit ?? original.current

  // What each type goes back to when it is picked again.
  const lastOfType = useRef<Record<EasingType, Easing>>({
    curve: curve ?? easing,
    spring: BUILT_IN_EASES.Spring,
    bounce: BUILT_IN_EASES.Bounce,
    hold: 'hold',
  })
  lastOfType.current[typeOfEasing(settled)] = settled

  ////// selection stuff //////
  if (hasMultipleValues && textInputMode === TextInputMode.init) {
    setTextInputMode(TextInputMode.multipleValues)
  }

  //////  Curve editing reactivity //////
  const editEasing = (newEasing: Easing) => {
    setTextInputMode(TextInputMode.auto)
    setQuery('')
    setInputValue(textOfEasing(newEasing))
    setEdit(newEasing)
  }
  const onCurveChange = (newHandles: CubicBezierHandles) => {
    editEasing(roundEasing(newHandles))

    // ensure that the text input is selected when curve is changing.
    inputRef.current?.select()
    inputRef.current?.focus()
  }
  const onCancelCurveChange = () => {}

  ////// Preset reactivity //////
  const isAllowed = curvesInRangeOnly ? staysInRange : () => true
  const projectPresets = useVal(easePresets)
  const {displayed, sectionSizes} = useMemo(() => {
    const project = projectPresets
      .map((preset): PresetItem => ({
        id: `project/${preset.name}`,
        label: preset.name,
        easing: preset.ease,
        preset,
      }))
      .filter((item) => isAllowed(item.easing))
    const builtIn = BUILT_IN_ITEMS.filter((item) => isAllowed(item.easing))
    const all = [...project, ...builtIn]
    if (query === '') {
      return {displayed: all, sectionSizes: [project.length, builtIn.length]}
    }
    const found = fuzzy
      .filter(query, all, {extract: (item) => item.label})
      .map((result) => result.original)
    return {displayed: found, sectionSizes: [found.length]}
  }, [query, projectPresets, curvesInRangeOnly])

  // Use the first preset in the search when the search changes
  useEffect(() => {
    if (query !== '' && displayed[0]) setEdit(displayed[0].easing)
  }, [query])

  ////// The project's presets //////
  const canSave = usePrism(canSaveEasePresets, [])
  // The preset being named: a new one, or one that gets another name.
  const [naming, setNaming] = useState<'new' | EasePreset | null>(null)
  const [menu, setMenu] = useState<{
    preset: EasePreset
    point: {clientX: number; clientY: number}
  } | null>(null)
  // A preset that has to be saved by hand, and why.
  const [toPaste, setToPaste] = useState<{
    name: string
    ease: Ease
    problem?: string
  } | null>(null)
  const [toDelete, setToDelete] = useState<EasePreset | null>(null)
  useKeepParentPopoverOpen(!!(naming || menu || toPaste || toDelete))

  const settledEase = settled === 'hold' ? null : roundEasing(settled)
  const stopNaming = () => {
    setNaming(null)
    inputRef.current?.focus()
  }
  const onName = async (name: string) => {
    if (naming === null || (naming === 'new' && !settledEase)) return
    stopNaming()
    if (naming !== 'new') {
      if (naming.name === name) return
      const result = await renameEasePreset(naming.name, name, naming.ease)
      if (!result.ok) notify.error('Couldn’t rename the preset', result.message)
      return
    }
    const ease = settledEase!
    if (!canSave) return setToPaste({name, ease})
    const result = await saveEasePreset(name, ease)
    if (!result.ok) setToPaste({name, ease, problem: result.message})
  }

  ////// Option grid specification and reactivity //////
  const onEasingOptionKeydown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      cancel()
      e.stopPropagation()
    } else if (e.key === 'Enter') {
      onRequestClose('key Enter')
      e.stopPropagation()
    }
  }
  const onEasingOptionMouseOver = (item: PresetItem) => {
    // Set the `textInputMode` to `auto` if it was `init` before
    // to enable the easing previews
    if (textInputMode === TextInputMode.init)
      setTextInputMode(TextInputMode.auto)
    setPreview(item.easing)
  }
  const onEasingOptionMouseOut = () => setPreview(null)
  const onSelectEasingOption = (item: PresetItem) => {
    setTempValue(item.easing)
    onRequestClose('selected easing option')

    return Outcome.Handled
  }

  // A map to store all html elements corresponding to easing options
  const optionRefs = useRef(
    new Map<string, React.RefObject<HTMLDivElement | null>>(),
  )
  const optionRef = (id: string) => {
    const refs = optionRefs.current
    if (!refs.has(id)) refs.set(id, {current: null})
    return refs.get(id)!
  }

  const [optionsContainerRef, optionsContainer] =
    useRefAndState<HTMLDivElement | null>(null)
  // Keep track of option container scroll position
  const [optionsScrollPosition, setOptionsScrollPosition] = useState(0)
  useEffect(() => {
    const listener = () => {
      setOptionsScrollPosition(optionsContainer?.scrollTop ?? 0)
    }
    optionsContainer?.addEventListener('scroll', listener)
    return () => optionsContainer?.removeEventListener('scroll', listener)
  }, [optionsContainer])

  const grid = useUIOptionGrid({
    items: displayed,
    keyOf: (item) => item.id,
    sectionSizes,
    uiColumns: PRESET_COLUMNS,
    onSelectItem: onSelectEasingOption,
    canVerticleExit(exitSide) {
      if (exitSide === 'top') {
        inputRef.current?.select()
        inputRef.current?.focus()
        return Outcome.Handled
      }
      return Outcome.Passthrough
    },
    renderItem: ({item, select}) => (
      <EasingOption
        key={item.id}
        preset={item}
        tabIndex={0}
        onKeyDown={onEasingOptionKeydown}
        ref={optionRef(item.id)}
        onMouseOver={() => onEasingOptionMouseOver(item)}
        onMouseOut={onEasingOptionMouseOut}
        onClick={select}
        onContextMenu={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (item.preset) {
            const {clientX, clientY} = e
            setMenu({preset: item.preset, point: {clientX, clientY}})
          }
        }}
        tooltipPlacement={
          (optionRef(item.id).current?.offsetTop ?? 0) -
            (optionsScrollPosition ?? 0) <
          PRESET_SIZE + APPROX_TOOLTIP_HEIGHT
            ? 'bottom'
            : 'top'
        }
        isSelected={areEasingsSimilar(easing, item.easing)}
      />
    ),
  })

  // When the user navigates highlight between presets, focus the preset el and set the
  // easing data to match the highlighted preset
  useLayoutEffect(() => {
    if (
      grid.currentSelection !== null &&
      document.activeElement !== inputRef.current // prevents taking focus away from input
    ) {
      const {id, easing: selected} = grid.currentSelection
      optionRef(id).current?.focus()
      setEdit(selected)
      if (query === '') setInputValue(textOfEasing(selected))
    }
  }, [grid.currentSelection?.id])

  return (
    <div className={styles.root}>
      <div className={styles.head}>
        <PopoverHead
          aside={
            <span className={styles.range}>
              {range[0].toFixed(2)} → {range[1].toFixed(2)}
              {unit}
            </span>
          }
        >
          {title}
        </PopoverHead>
      </div>
      <PopoverBody className={styles.body}>
        <SearchInput
          value={inputValue}
          placeholder={
            textInputMode === TextInputMode.multipleValues
              ? 'Multiple easings selected'
              : 'Search or type an ease...'
          }
          onPaste={setTimeoutFunction(onInputChange)}
          onChange={onInputChange}
          ref={inputRef}
          onKeyDown={onSearchKeyDown}
        />
        <ScrollArea
          // Also keeps the arrow keys from moving the playhead
          role="listbox"
          aria-label="Presets"
          viewportClassName={styles.grid}
          viewportRef={optionsContainerRef}
          onKeyDown={(evt) => grid.onParentEltKeyDown(evt)}
        >
          {query === '' && sectionSizes[0] > 0 ? (
            <>
              <div className={styles.section}>Project</div>
              {grid.gridItems.slice(0, sectionSizes[0])}
              <div className={styles.section}>Built-in</div>
              {grid.gridItems.slice(sectionSizes[0])}
            </>
          ) : (
            grid.gridItems
          )}
          {grid.gridItems.length === 0 ? (
            <div className={styles.noResults}>No results found</div>
          ) : undefined}
        </ScrollArea>
        {!curvesInRangeOnly && (
          <SegmentedControl
            aria-label="Easing type"
            className={styles.types}
            value={typeOfEasing(settled)}
            onChange={(type) => editEasing(lastOfType.current[type])}
            options={EASING_TYPES}
          />
        )}
        <div
          className={styles.canvas}
          style={{height: canvasHeight}}
          onClick={() => inputRef.current?.focus()}
        >
          <CurveSegmentEditor
            easing={easing}
            otherEasings={otherEasings}
            clampValues={curvesInRangeOnly}
            onCurveChange={onCurveChange}
            onCancelCurveChange={onCancelCurveChange}
          />
          <div
            className={styles.resizeHandle}
            data-testid="easing-canvas-resize"
            onPointerDown={onResizePointerDown}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
        {naming ? (
          <EasePresetNameField
            key={naming === 'new' ? '' : naming.name}
            current={naming === 'new' ? undefined : naming.name}
            onSubmit={(name) => void onName(name)}
            onCancel={stopNaming}
          />
        ) : (
          <div className={styles.settings}>
            <EasingSettings
              easing={settled}
              duration={unit === 's' ? range[1] - range[0] : undefined}
              onChange={editEasing}
            />
            <Tooltip content="Save as preset">
              <IconButton
                label="Save as preset"
                size="sm"
                className={styles.save}
                disabled={!settledEase}
                onClick={() => setNaming('new')}
              >
                <Plus />
              </IconButton>
            </Tooltip>
          </div>
        )}
      </PopoverBody>
      {menu && (
        <EasePresetMenu
          {...menu}
          canSave={canSave}
          currentEase={settledEase}
          onRename={() => setNaming(menu.preset)}
          onDelete={() => setToDelete(menu.preset)}
          onClose={() => setMenu(null)}
        />
      )}
      {toDelete && (
        <EasePresetDeleteDialog
          preset={toDelete}
          onClose={() => setToDelete(null)}
        />
      )}
      {toPaste && (
        <EasePresetPasteDialog {...toPaste} onClose={() => setToPaste(null)} />
      )}
    </div>
  )
}

export default EasingEditor

function discardTempValue(
  tempTransaction: React.MutableRefObject<CommitOrDiscard | null>,
): void {
  tempTransaction.current?.discard()
  tempTransaction.current = null
}

function setTimeoutFunction(f: Function, timeout?: number) {
  return () => setTimeout(f, timeout)
}
