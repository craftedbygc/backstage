import React, {useLayoutEffect, useMemo, useRef} from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import BasicStringInput from '@unseenco/backstage/studio/uiComponents/form/BasicStringInput'
import PopoverForm from '@unseenco/backstage/studio/uiComponents/Popover/PopoverForm'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'

export type TweenNameEditorTarget = {
  sheetObject: SheetObject
  trackId: SequenceTrackId
  keyframe: Keyframe
}

export function getSharedTweenLabel(
  targets: Array<{keyframe: Keyframe}>,
): string | undefined {
  if (targets.length === 0) return undefined

  const firstLabel = targets[0].keyframe.tweenLabel
  if (!firstLabel) return undefined

  const allMatch = targets.every(
    (target) => target.keyframe.tweenLabel === firstLabel,
  )

  return allMatch ? firstLabel : undefined
}

const TweenNameEditorPopover: React.FC<{
  targets: TweenNameEditorTarget[]
  onRequestClose: (reason: string) => void
}> = ({targets, onRequestClose}) => {
  const initialLabel = getSharedTweenLabel(targets) ?? ''

  // Outlives re-renders: the popover re-renders as the temporary label shows
  // on the track, and `targets` is a new array each time.
  const tempRef = useRef<CommitOrDiscard | undefined>(undefined)

  const fns = useMemo(() => {
    const temp = tempRef

    return {
      temporarilySetValue(newLabel: string): void {
        if (temp.current) {
          temp.current.discard()
          temp.current = undefined
        }
        temp.current = getStudio()!.tempTransaction(({stateEditors}) => {
          for (const target of targets) {
            stateEditors.coreByProject.historic.sheetsById.sequence.setTweenLabel(
              {
                ...target.sheetObject.address,
                trackId: target.trackId,
                keyframeId: target.keyframe.id,
                tweenLabel: newLabel,
              },
            )
          }
        })
      },
      discardTemporaryValue(): void {
        if (temp.current) {
          temp.current.discard()
          temp.current = undefined
        }
      },
      permanentlySetValue(newLabel: string): void {
        if (temp.current) {
          temp.current.discard()
          temp.current = undefined
        }
        getStudio()!.transaction(({stateEditors}) => {
          for (const target of targets) {
            stateEditors.coreByProject.historic.sheetsById.sequence.setTweenLabel(
              {
                ...target.sheetObject.address,
                trackId: target.trackId,
                keyframeId: target.keyframe.id,
                tweenLabel: newLabel,
              },
            )
          }
        })
      },
    }
  }, [targets])

  const inputRef = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    inputRef.current!.focus()
  }, [])

  return (
    <PopoverForm
      title="Tween"
      label="Name"
      help="Shows on the connector. Shared by every key in an aggregate."
    >
      {(id) => (
        <BasicStringInput
          id={id}
          variant="field"
          value={initialLabel}
          {...fns}
          isValid={() => true}
          inputRef={inputRef}
          onBlur={() => onRequestClose('blur')}
        />
      )}
    </PopoverForm>
  )
}

export default TweenNameEditorPopover
