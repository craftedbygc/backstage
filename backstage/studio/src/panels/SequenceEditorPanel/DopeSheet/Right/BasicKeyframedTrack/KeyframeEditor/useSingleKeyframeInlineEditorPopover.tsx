import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import React, {useCallback, useEffect} from 'react'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import type {
  CloseFn,
  OpenFn,
} from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import {DeterminePropEditorForKeyframeTree} from './DeterminePropEditorForSingleKeyframe'
import styles from './KeyframeValuePopover.module.css'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {
  PropTypeConfig_AllSimples,
  PropTypeConfig_Compound,
  PropTypeConfig_Enum,
} from '@unseenco/backstage/propTypes'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {UnknownValidCompoundProps} from '@unseenco/backstage/propTypes/internals'

function firstPrimitive(
  trees: EditingOptionsTree[],
): PrimitivePropEditingOptions | undefined {
  for (const tree of trees) {
    if (tree.type === 'primitiveProp') return tree
    const found = firstPrimitive(tree.children)
    if (found) return found
  }
  return undefined
}

/**
 * The head of the keyframe value popover (tray.css `.kfv-head`): the prop's
 * name, the key's time, and where the prop lives.
 */
const KeyframeValueHead: React.FC<{trees: EditingOptionsTree[]}> = ({
  trees,
}) => {
  const first = firstPrimitive(trees)
  if (!first) return null
  const single = trees.length === 1 && trees[0] === first
  const path = first.pathToProp.map(String)
  const objectKey = sheetObjectDisplayName(first.sheetObject.address.objectKey)
  return (
    <div className={styles.head}>
      <b className={styles.name}>
        {single ? path[path.length - 1] : objectKey}
      </b>
      <span>at {Number(first.keyframe.position.toFixed(2))}s</span>
      {single ? (
        <span className={styles.path}>
          {objectKey}
          {path.length > 1 ? ` · ${path.slice(0, -1).join('.')}` : ''}
        </span>
      ) : null}
    </div>
  )
}

let openKeyframeInlineEditorPopoverClose: CloseFn | null = null

function closeOpenKeyframeInlineEditorPopover(reason: string) {
  openKeyframeInlineEditorPopoverClose?.(reason)
  openKeyframeInlineEditorPopoverClose = null
}

function hasNonZeroLayoutRect(el: Element): boolean {
  const {width, height} = el.getBoundingClientRect()
  return width > 0 || height > 0
}

/** Prefer a mounted trigger with real layout bounds (avoids popover at 0,0). */
export function resolveKeyframePopoverTarget(
  event: React.MouseEvent | MouseEvent | {clientX: number; clientY: number},
  target: Element | null | undefined,
): Element {
  if (target instanceof Element && hasNonZeroLayoutRect(target)) {
    return target
  }
  if (
    'currentTarget' in event &&
    event.currentTarget instanceof Element &&
    hasNonZeroLayoutRect(event.currentTarget)
  ) {
    return event.currentTarget
  }
  if ('target' in event && event.target instanceof Element) {
    return event.target
  }
  if (target instanceof Element) {
    return target
  }
  throw new Error(
    'useKeyframeInlineEditorPopover: could not resolve popover anchor element',
  )
}

/** The editor that pops up when directly clicking a Keyframe. */
export function useKeyframeInlineEditorPopover(
  props: EditingOptionsTree[] | null,
) {
  const popover = usePopover(
    {
      debugName: 'useKeyframeInlineEditorPopover',
    },
    () => (
      <BasicPopover showPopoverEdgeTriangle className={styles.popover}>
        {!Array.isArray(props) ? undefined : (
          <>
            <KeyframeValueHead trees={props} />
            <div className={styles.body}>
              {props.map((prop, i) => (
                <DeterminePropEditorForKeyframeTree
                  key={i}
                  {...prop}
                  // Don't autofocus the value — leave the popover ready for
                  // scrub or a deliberate click-to-type on the value.
                  indent={0}
                />
              ))}
            </div>
          </>
        )}
      </BasicPopover>
    ),
  )

  const releaseIfActive = useCallback((close: CloseFn) => {
    if (openKeyframeInlineEditorPopoverClose === close) {
      openKeyframeInlineEditorPopoverClose = null
    }
  }, [])

  const close = useCallback<CloseFn>(
    (reason) => {
      releaseIfActive(close)
      popover.close(reason)
    },
    [popover.close, releaseIfActive],
  )

  const open = useCallback<OpenFn>(
    (e, target) => {
      closeOpenKeyframeInlineEditorPopover(
        'replaced by another keyframe inline editor',
      )
      popover.open(e, resolveKeyframePopoverTarget(e, target))
      openKeyframeInlineEditorPopoverClose = close
    },
    [popover.open, close],
  )

  const toggle = useCallback<OpenFn>(
    (e, target) => {
      if (popover.isOpen) {
        close('toggled')
      } else {
        closeOpenKeyframeInlineEditorPopover(
          'replaced by another keyframe inline editor',
        )
        popover.open(e, resolveKeyframePopoverTarget(e, target))
        openKeyframeInlineEditorPopoverClose = close
      }
    },
    [popover.isOpen, popover.open, close],
  )

  useEffect(() => {
    if (!popover.isOpen) {
      releaseIfActive(close)
    }
  }, [popover.isOpen, close, releaseIfActive])

  useEffect(() => {
    return () => {
      releaseIfActive(close)
    }
  }, [close, releaseIfActive])

  return {...popover, open, toggle, close}
}

export type EditingOptionsTree =
  | SheetObjectEditingOptionsTree
  | PropWithChildrenEditingOptionsTree
  | PrimitivePropEditingOptions
export type SheetObjectEditingOptionsTree = {
  type: 'sheetObject'
  sheetObject: SheetObject
  children: EditingOptionsTree[]
}
export type PropWithChildrenEditingOptionsTree = {
  type: 'propWithChildren'
  propConfig: PropTypeConfig_Compound<UnknownValidCompoundProps>
  pathToProp: PathToProp
  children: EditingOptionsTree[]
}
export type PrimitivePropEditingOptions = {
  type: 'primitiveProp'
  keyframe: Keyframe
  propConfig: PropTypeConfig_AllSimples | PropTypeConfig_Enum // note: enums are not implemented yet
  sheetObject: SheetObject
  trackId: SequenceTrackId
  pathToProp: PathToProp
}
