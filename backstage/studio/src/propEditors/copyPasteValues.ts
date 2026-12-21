import {Atom, val} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {collectValues, planPaste} from './matchCopiedValues'
import type {CopiedValue} from './matchCopiedValues'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {notify} from '@unseenco/backstage/studio/notify'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

//region copy mode state
interface CopyState {
  source: SheetObject
  values: CopiedValue[]
  /** Objects ticked in the outline. */
  targets: SheetObject[]
}

const copyState = new Atom<CopyState | null>(null)

/** Reactive: read inside a prism or `useVal`. */
export const copyStatePointer = copyState.pointer

export function isCopyMode(): boolean {
  return val(copyState.pointer) !== null
}

function isEditable(obj: SheetObject): boolean {
  return !isGsapSheetObjectKey(obj.address.objectKey)
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const t = e.target as HTMLElement | null
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))
    return
  cancelCopy()
}

export function cancelCopy(): void {
  if (copyState.get() === null) return
  copyState.set(null)
  window.removeEventListener('keydown', onKeyDown)
}

/** Snapshot the object's current prop values and enter copy mode. */
export function copyValues(obj: SheetObject): void {
  const config = val(obj.template.configPointer)
  if (!config) return
  const values = collectValues(config, (path) =>
    obj.getValueByPointer(
      pointerDeep(
        obj.propsP as Pointer<$IntentionalAny>,
        path,
      ) as $IntentionalAny,
    ),
  )
  const wasOn = copyState.get() !== null
  copyState.set({source: obj, values, targets: []})
  if (!wasOn) window.addEventListener('keydown', onKeyDown)
  notify.info(
    'Copied values',
    `Copied **${values.length}** values from **${obj.address.objectKey}**. Tick objects in the outline, then choose "Paste all values" (Esc cancels).`,
    [],
    true,
  )
}

export function isCopyTarget(obj: SheetObject): boolean {
  return !!val(copyState.pointer)?.targets.includes(obj)
}

export function toggleCopyTarget(obj: SheetObject): void {
  const s = copyState.get()
  if (!s) return
  copyState.set({
    ...s,
    targets: s.targets.includes(obj)
      ? s.targets.filter((t) => t !== obj)
      : [...s.targets, obj],
  })
}

/**
 * Paste the copied values onto the ticked objects, or onto `clicked` if none
 * are ticked. One transaction, so one undo step. Leaves copy mode.
 */
export function pasteValues(clicked: SheetObject): void {
  const s = copyState.get()
  if (!s) return
  const requested = s.targets.length > 0 ? s.targets : [clicked]
  const targets = requested.filter(
    (t) =>
      t !== s.source &&
      isEditable(t) &&
      !!t.sheet.getObject(t.address.objectKey),
  )
  if (targets.length === 0) {
    notify.warning(
      'Nothing to paste to',
      'Pick an object other than the one you copied from.',
      [],
      true,
    )
    return
  }

  let pasted = 0
  let skipped = 0
  let touched = 0
  const plans = targets.map((t) => {
    const variant = getStudioActiveSequenceVariant(t.sheet.address)
    const tracks = t.template
      .getMapOfValidSequenceTracks_forStudio(variant)
      .getValue()
    const plan = planPaste(
      s.values,
      val(t.template.configPointer) as PropTypeConfig | undefined,
      (path) => typeof getDeep(tracks, path) === 'string',
    )
    return {target: t, plan}
  })

  getStudio()!.transaction(({set}) => {
    for (const {target, plan} of plans) {
      for (const {path, value} of plan.apply) {
        set(
          pointerDeep(
            target.propsP as Pointer<$IntentionalAny>,
            path,
          ) as $IntentionalAny,
          value,
        )
      }
    }
  })

  // Counted outside the transaction callback, which may run more than once.
  for (const {plan} of plans) {
    skipped += plan.skipped
    pasted += plan.apply.length
    if (plan.apply.length > 0) touched++
  }

  cancelCopy()
  const objs = `${touched} object${touched === 1 ? '' : 's'}`
  const msg =
    `Pasted **${pasted}** values to ${objs}` +
    (skipped > 0 ? `, ${skipped} props skipped (no matching prop).` : '.')
  if (pasted === 0) {
    notify.warning('Nothing pasted', msg, [], true)
  } else {
    notify.success('Pasted values', msg, [], true)
  }
}
//endregion

/**
 * "Copy all values", and while copy mode is on, "Paste all values" and
 * "Cancel copy". Call inside a prism so the items follow copy mode.
 */
export function getCopyPasteMenuItems(obj: SheetObject): ContextMenuItem[] {
  if (!isEditable(obj)) return []
  const s = val(copyState.pointer)
  const items: ContextMenuItem[] = [
    {
      type: 'normal',
      label: 'Copy all values',
      callback: () => copyValues(obj),
    },
  ]
  if (s) {
    const count = s.targets.length
    items.push(
      {
        type: 'normal',
        label:
          count > 0
            ? `Paste all values to ${count} checked`
            : 'Paste all values',
        enabled: count > 0 || s.source !== obj,
        callback: () => pasteValues(obj),
      },
      {type: 'normal', label: 'Cancel copy', callback: cancelCopy},
    )
  }
  return items
}
