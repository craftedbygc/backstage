import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {ContextMenuItem} from '@unseenco/backstage/studio/uiComponents/chordial/chordialInternals'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import {getPropClipNote} from './clipModel'
import type {PropClipNote} from './clipModel'
import {openClipSource} from './editClips'

/**
 * For the menu of a prop that a clip drives: which clip it is, and the way to
 * the animation it plays. For a compound, that of every prop in it.
 *
 * Call inside a prism.
 */
export function getDrivenPropMenuItems(
  obj: SheetObject,
  propConfig: PropTypeConfig,
  path: PathToProp,
  variant: SequenceVariantId,
): ContextMenuItem[] {
  const notes = stableVal(
    'drivenMenu',
    () => {
      const byLabel = new Map<string, PropClipNote>()
      for (const leaf of iteratePropType(propConfig, path)) {
        if (isPropConfigComposite(leaf.conf)) continue
        const note = getPropClipNote(obj, leaf.path, variant)
        if (note?.mode === 'replace') byLabel.set(note.label, note)
      }
      return [...byLabel.values()]
    },
    [obj, propConfig, variant],
  )
  return notes.flatMap(({label, source}): ContextMenuItem[] => [
    {type: 'normal', label, enabled: false},
    {
      type: 'normal',
      label: 'Open source',
      callback: () => openClipSource(obj, source),
    },
  ])
}
