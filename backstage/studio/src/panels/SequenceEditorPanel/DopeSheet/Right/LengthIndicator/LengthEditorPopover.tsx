import type {Pointer} from '@unseenco/backstage/dataverse'
import React, {useLayoutEffect, useMemo, useRef} from 'react'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {usePrism, useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {BasicNumberInputNudgeFn} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import PopoverForm from '@unseenco/backstage/studio/uiComponents/Popover/PopoverForm'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'

const greaterThanZero = (v: number) => isFinite(v) && v > 0

const nudge: BasicNumberInputNudgeFn = ({deltaX}) => deltaX * 0.25

const LengthEditorPopover: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  /**
   * Called when user hits enter/escape
   */
  onRequestClose: (reason: string) => void
}> = ({layoutP}) => {
  const sheet = useVal(layoutP.sheet)

  const fns = useMemo(() => {
    let tempTransaction: CommitOrDiscard | undefined

    return {
      temporarilySetValue(newLength: number): void {
        if (tempTransaction) {
          tempTransaction.discard()
          tempTransaction = undefined
        }
        tempTransaction = getStudio()!.tempTransaction(({stateEditors}) => {
          stateEditors.coreByProject.historic.sheetsById.sequence.setLength({
            ...sheet.address,
            sequenceVariant: getStudioActiveSequenceVariant(sheet.address),
            length: newLength,
          })
        })
      },
      discardTemporaryValue(): void {
        if (tempTransaction) {
          tempTransaction.discard()
          tempTransaction = undefined
        }
      },
      permanentlySetValue(newLength: number): void {
        if (tempTransaction) {
          tempTransaction.discard()
          tempTransaction = undefined
        }
        getStudio()!.transaction(({stateEditors}) => {
          stateEditors.coreByProject.historic.sheetsById.sequence.setLength({
            ...sheet.address,
            sequenceVariant: getStudioActiveSequenceVariant(sheet.address),
            length: newLength,
          })
        })
      },
    }
  }, [layoutP, sheet])

  const inputRef = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    inputRef.current!.focus()
  }, [])

  return usePrism(() => {
    const sequence = getStudioSequence(sheet)
    const sequenceLength = sequence.length

    return (
      <PopoverForm
        title="Sequence length"
        label="Length"
        help="Keys past the end stay, greyed."
      >
        {(id) => (
          <BasicNumberInput
            id={id}
            value={sequenceLength}
            {...fns}
            isValid={greaterThanZero}
            inputRef={inputRef}
            nudge={nudge}
            unit={isSheetInPageMode(sheet) ? undefined : 's'}
          />
        )}
      </PopoverForm>
    )
  }, [sheet, fns, inputRef])
}

export default LengthEditorPopover
