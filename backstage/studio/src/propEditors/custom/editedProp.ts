import type {IEditingTools} from '@unseenco/backstage/studio/propEditors/utils/IEditingTools'
import type {EditedPropValue, IEditedProp} from './propEditorDefinition'

/** What the row gives the editor on each render. */
export type EditedPropSource = EditedPropValue<unknown> & {
  label: string
  tools: IEditingTools<any>
}

/** An editor's `prop`, over the editing tools that Studio's own controls use. */
export function createEditedProp(initial: EditedPropSource) {
  let now = initial
  let isScrubbing = false
  const listeners = new Set<(now: EditedPropValue<unknown>) => void>()

  const read = (): EditedPropValue<unknown> => ({
    value: now.value,
    mixed: now.mixed,
  })

  const prop: IEditedProp = {
    get value() {
      return now.value
    },
    get mixed() {
      return now.mixed
    },
    get label() {
      return now.label
    },
    onChange(fn, {signal} = {}) {
      if (signal?.aborted) return () => {}
      // Its own entry, so that the same function can be added twice
      const listener = (value: EditedPropValue<unknown>) => fn(value)
      listeners.add(listener)
      const stop = () => {
        listeners.delete(listener)
      }
      signal?.addEventListener('abort', stop, {once: true})
      fn(read())
      return stop
    },
    scrub(value) {
      isScrubbing = true
      now.tools.temporarilySetValue(value)
    },
    set(value) {
      isScrubbing = false
      now.tools.permanentlySetValue(value)
    },
    discard() {
      if (!isScrubbing) return
      isScrubbing = false
      now.tools.discardTemporaryValue()
    },
    uploadAsset: (file) => now.tools.createAsset(file),
    getAssetUrl: (asset) => now.tools.getAssetUrl(asset),
  }

  const update = (next: EditedPropSource) => {
    const changed =
      next.value !== now.value ||
      next.mixed !== now.mixed ||
      // Studio gives a new one when asset URLs change, as once they are known
      next.tools.getAssetUrl !== now.tools.getAssetUrl
    now = next
    if (!changed) return
    for (const listener of [...listeners]) {
      try {
        listener(read())
      } catch (e) {
        console.error(e)
      }
    }
  }

  return {prop, update}
}
