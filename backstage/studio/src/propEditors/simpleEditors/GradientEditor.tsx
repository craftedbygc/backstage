import {
  addStop,
  addStopBeside,
  changeStop,
  placeAfterKey,
  removeStop,
} from '@unseenco/backstage-shared/gradients/editGradient'
import type {GradientSelection} from '@unseenco/backstage-shared/gradients/editGradient'
import type {
  Gradient,
  GradientStop,
} from '@unseenco/backstage-shared/gradients/gradient'
import {decorateRgba} from '@unseenco/backstage-shared/utils/color'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import type {IEditingTools} from '@unseenco/backstage/studio/propEditors/utils/IEditingTools'
import {RgbaColorPicker} from '@unseenco/backstage/studio/uiComponents/colorPicker'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import {Minus, Plus} from '@unseenco/backstage/studio/uiComponents/icons'
import useDrag from '@unseenco/backstage/studio/uiComponents/useDrag'
import React, {useLayoutEffect, useRef, useState} from 'react'
import styles from './GradientPropEditor.module.css'

const PERCENT: [number, number] = [0, 100]

/**
 * Edits the stops of a gradient. The changes up to a `commit()` are one undo
 * step.
 */
function useStops(gradient: Gradient, editingTools: IEditingTools<Gradient>) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  // Two edits can come before the next render: leaving a field to press a stop
  // sets what was typed first.
  const nowRef = useRef<GradientSelection>({
    stops: gradient,
    index: selectedIndex,
  })
  /** The edit under way: what was there before it, and what it changes. */
  const editRef = useRef<{
    before: GradientSelection
    from: GradientSelection
  }>(undefined)
  const toolsRef = useRef(editingTools)
  toolsRef.current = editingTools
  useLayoutEffect(() => {
    nowRef.current.stops = gradient
  }, [gradient])

  const select = (index: number) => {
    nowRef.current.index = index
    setSelectedIndex(index)
  }

  const now = (): GradientSelection => {
    const {stops, index} = nowRef.current
    // Undo can take away the selected one
    return {stops, index: Math.min(index, stops.length - 1)}
  }

  const apply = ({stops, index}: GradientSelection) => {
    const before = now()
    editRef.current ??= {before, from: before}
    nowRef.current.stops = stops
    select(index)
    toolsRef.current.temporarilySetValue(stops)
  }

  const commit = () => {
    if (!editRef.current) return
    editRef.current = undefined
    toolsRef.current.permanentlySetValue(nowRef.current.stops)
  }

  const discard = () => {
    if (editRef.current) {
      const {stops, index} = editRef.current.before
      nowRef.current.stops = stops
      select(index)
      editRef.current = undefined
    }
    toolsRef.current.discardTemporaryValue()
  }

  return {
    index: Math.min(selectedIndex, gradient.length - 1),
    now,
    select,
    commit,
    discard,
    /** Changes the selected stop. The others are as they were before the edit. */
    change: (part: Partial<GradientStop>) =>
      apply(changeStop(editRef.current?.from ?? now(), part)),
    add(added: GradientSelection) {
      apply(added)
      // Moving it from here on moves the new one
      editRef.current!.from = added
    },
    remove() {
      const {stops} = now()
      const rest = removeStop(now())
      if (rest.stops === stops) return
      apply(rest)
      commit()
    },
  }
}

/**
 * A bar with the stops of a gradient on it, and the colour picker for the
 * selected one. Drag a stop to move it, press the bar to add one.
 */
export function GradientEditor({
  gradient,
  editingTools,
}: {
  gradient: Gradient
  editingTools: IEditingTools<Gradient>
}) {
  const stops = useStops(gradient, editingTools)
  const {index} = stops
  const {color, at} = gradient[index]
  const [bar, setBar] = useState<HTMLElement | null>(null)

  const [isDragging] = useDrag(bar, {
    debugName: 'GradientEditor',
    lockCSSCursorTo: 'ew-resize',
    onDragStart(event) {
      const handle = (event.target as Element).closest<HTMLElement>(
        '[role=slider]',
      )
      // First, so that a field that has the focus sets its value
      ;(handle ?? bar!).focus()
      if (handle) {
        stops.select(Array.from(bar!.children).indexOf(handle))
      } else {
        const {left, width} = bar!.getBoundingClientRect()
        stops.add(addStop(stops.now().stops, (event.clientX - left) / width))
      }
      const {stops: all, index: i} = stops.now()
      const startAt = all[i].at
      return {
        onDrag: (dx) => stops.change({at: startAt + dx / bar!.offsetWidth}),
        onDragEnd: (_, end) =>
          end?.type === 'pointerup' ? stops.commit() : stops.discard(),
      }
    },
  })

  // Moving a stop past another gives it another handle
  useLayoutEffect(() => {
    const {activeElement} = (bar?.getRootNode() ?? document) as Document
    if (!bar || !bar.contains(activeElement)) return
    const handle = bar.children[index] as HTMLElement
    if (handle !== activeElement) handle.focus()
  }, [bar, index, gradient.length])

  const isMovingWithKeys = useRef(false)
  const endKeys = () => {
    if (!isMovingWithKeys.current) return
    isMovingWithKeys.current = false
    stops.commit()
  }
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isDragging) return
    const now = stops.now()
    const to = placeAfterKey(event, now.stops[now.index].at)
    if (to !== undefined) {
      isMovingWithKeys.current = true
      stops.change({at: to})
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      endKeys()
      stops.remove()
    } else {
      return
    }
    // They're also shortcuts, such as for the playhead
    event.preventDefault()
    event.stopPropagation()
  }

  const setPlace = (percent: number) => stops.change({at: percent / 100})
  const addBeside = () => {
    stops.add(addStopBeside(stops.now()))
    stops.commit()
  }

  return (
    <>
      <div className={styles.stops}>
        <div
          ref={setBar}
          className={styles.bar}
          style={
            {'--gradient': `linear-gradient(90deg, ${gradient})`} as object
          }
          tabIndex={-1}
          onKeyDown={onKeyDown}
          onKeyUp={endKeys}
          onBlur={(event) => {
            if (!bar!.contains(event.relatedTarget)) endKeys()
          }}
        >
          {gradient.map((stop, i) => {
            const percent = Number((stop.at * 100).toFixed(1))
            return (
              <div
                key={i}
                role="slider"
                tabIndex={0}
                className={styles.handle}
                style={
                  {left: `${percent}%`, '--color': `${stop.color}`} as object
                }
                data-selected={i === index ? '' : undefined}
                aria-label={`Colour ${i + 1} of ${gradient.length}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={`${stop.color} at ${percent}%`}
                onFocus={() => stops.select(i)}
              />
            )
          })}
        </div>
        <div className={styles.row}>
          <div className={styles.place}>
            <BasicNumberInput
              label="Position"
              value={at * 100}
              range={PERCENT}
              precision={1}
              suffix="%"
              nudge={({deltaX}) => deltaX * 0.5}
              temporarilySetValue={setPlace}
              permanentlySetValue={(percent) => {
                setPlace(percent)
                stops.commit()
              }}
              discardTemporaryValue={stops.discard}
            />
          </div>
          <Tooltip content="Add a colour">
            <IconButton label="Add a colour" size="sm" onClick={addBeside}>
              <Plus />
            </IconButton>
          </Tooltip>
          <Tooltip content="Remove this colour">
            <IconButton
              label="Remove this colour"
              size="sm"
              disabled={gradient.length <= 2}
              onClick={stops.remove}
            >
              <Minus />
            </IconButton>
          </Tooltip>
        </div>
      </div>
      <RgbaColorPicker
        color={{r: color.r, g: color.g, b: color.b, a: color.a}}
        temporarilySetValue={(picked) =>
          stops.change({color: decorateRgba(picked)})
        }
        permanentlySetValue={(picked) => {
          stops.change({color: decorateRgba(picked)})
          stops.commit()
        }}
        discardTemporaryValue={stops.discard}
      />
    </>
  )
}
