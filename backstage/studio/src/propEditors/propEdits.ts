/** Edits to one prop of one object, to run in a transaction. */
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import pointerDeep from '@unseenco/backstage-shared/utils/pointerDeep'
import type {
  $FixMe,
  SerializablePrimitive,
} from '@unseenco/backstage-shared/utils/types'
import {withoutAddedByClips} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

/** Drops the prop's keyframes and keeps the value it has at the playhead. */
export function makePropStatic(
  stateEditors: IStateEditors,
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
): void {
  stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsStatic(
    {
      ...obj.address,
      pathToProp: path,
      sequenceVariant: variant,
      value: withoutAddedByClips(
        obj,
        path,
        variant,
        getStudioSequence(obj.sheet).position,
        obj.getValueByPointer(
          pointerDeep(obj.propsP as $FixMe, path) as $FixMe,
        ),
      ) as SerializablePrimitive,
    },
  )
  obj.unsetVisitorValue(path)
}

export function makePropSequenced(
  stateEditors: IStateEditors,
  obj: SheetObject,
  path: PathToProp,
  variant: SequenceVariantId,
  propConfig: PropTypeConfig,
): void {
  if (obj.template.isNonSequencablePropPath(path)) return
  stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
    {...obj.address, pathToProp: path, sequenceVariant: variant},
    propConfig,
  )
  obj.unsetVisitorValue(path)
}
