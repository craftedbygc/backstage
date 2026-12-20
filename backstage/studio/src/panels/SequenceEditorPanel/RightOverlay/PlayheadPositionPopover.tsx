import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {usePrism} from '@unseenco/backstage/react'
import type {BasicNumberInputNudgeFn} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import PopoverForm from '@unseenco/backstage/studio/uiComponents/Popover/PopoverForm'
import {useLayoutEffect, useMemo, useRef} from 'react'
import React from 'react'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {val} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import clamp from 'lodash-es/clamp'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {syncPageScrollToSequencePosition} from '@unseenco/backstage/studio/sheets/syncPageScrollToSequencePosition'

const greaterThanOrEqualToZero = (v: number) => isFinite(v) && v >= 0

const nudge: BasicNumberInputNudgeFn = ({deltaX}) => deltaX * 0.25

const PlayheadPositionPopover: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  /**
   * Called when user hits enter/escape
   */
  onRequestClose: (reason: string) => void
}> = ({layoutP, onRequestClose}) => {
  const sheet = val(layoutP.sheet)
  const sequence = getStudioSequence(sheet)

  const fns = useMemo(() => {
    let tempPosition: number | undefined
    const originalPosition = sequence.position

    return {
      temporarilySetValue(newPosition: number): void {
        if (tempPosition) {
          tempPosition = undefined
        }
        tempPosition = clamp(newPosition, 0, sequence.length)
        sequence.position = tempPosition
        syncPageScrollToSequencePosition(sheet)
      },
      discardTemporaryValue(): void {
        if (tempPosition) {
          tempPosition = undefined
          sequence.position = originalPosition
          onRequestClose('discardTemporaryValue')
        }
      },
      permanentlySetValue(newPosition: number): void {
        if (tempPosition) {
          tempPosition = undefined
        }
        sequence.position = clamp(newPosition, 0, sequence.length)
        syncPageScrollToSequencePosition(sheet)
        onRequestClose('permanentlySetValue')
      },
    }
  }, [layoutP, sequence, sheet, onRequestClose])

  const inputRef = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    inputRef.current!.focus()
  }, [])

  return usePrism(() => {
    const sequence = getStudioSequence(sheet)

    const value = Number(val(sequence.pointer.position).toFixed(3))

    return (
      <PopoverForm title="Sequence position" label="Time">
        {(id) => (
          <BasicNumberInput
            id={id}
            value={value}
            {...fns}
            isValid={greaterThanOrEqualToZero}
            inputRef={inputRef}
            nudge={nudge}
            unit={isSheetInPageMode(sheet) ? undefined : 's'}
          />
        )}
      </PopoverForm>
    )
  }, [sheet, fns, inputRef])
}

export default PlayheadPositionPopover
