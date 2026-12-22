import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useLayoutEffect, useMemo, useRef} from 'react'
import {usePrism} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {BasicNumberInputNudgeFn} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import type {CommitOrDiscard} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import PopoverForm from '@unseenco/backstage/studio/uiComponents/Popover/PopoverForm'
import BasicPopover from '@unseenco/backstage/studio/uiComponents/Popover/BasicPopover'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {
  getStudioActiveSequenceVariant,
  getStudioSequence,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import styles from './PlaybackControls.module.css'

type TransactionFn = Parameters<ReturnType<typeof getStudio>['transaction']>[0]

export const isValidSubUnitsPerUnit = (v: number) =>
  Number.isInteger(v) && v >= 1 && v <= 1000

const nudge: BasicNumberInputNudgeFn = ({deltaX}) => Math.round(deltaX * 0.25)

const SubUnitsPopover: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  const sheet = val(layoutP.sheet)

  const fns = useMemo(() => {
    let tempTransaction: CommitOrDiscard | undefined
    const run =
      (subUnitsPerUnit: number): TransactionFn =>
      ({stateEditors}) => {
        stateEditors.coreByProject.historic.sheetsById.sequence.setSubUnitsPerUnit(
          {
            ...sheet.address,
            sequenceVariant: getStudioActiveSequenceVariant(sheet.address),
            subUnitsPerUnit,
          },
        )
      }
    const discard = () => {
      tempTransaction?.discard()
      tempTransaction = undefined
    }
    return {
      temporarilySetValue(v: number): void {
        discard()
        tempTransaction = getStudio().tempTransaction(run(v))
      },
      discardTemporaryValue: discard,
      permanentlySetValue(v: number): void {
        discard()
        getStudio().transaction(run(v))
      },
    }
  }, [sheet])

  const inputRef = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    inputRef.current!.focus()
  }, [])

  return usePrism(() => {
    const sequence = getStudioSequence(sheet)
    return (
      <PopoverForm
        title="Frame rate"
        label="Frames / s"
        help="Sets the grid the playhead and keys snap to. Existing keys stay where they are."
      >
        {(id) => (
          <BasicNumberInput
            id={id}
            value={sequence.subUnitsPerUnit}
            {...fns}
            isValid={isValidSubUnitsPerUnit}
            inputRef={inputRef}
            nudge={nudge}
          />
        )}
      </PopoverForm>
    )
  }, [sheet, fns, inputRef])
}

/**
 * The sequence's sub-units per unit (frames per second), next to the playhead
 * time in the sequencer's bar. Click to change it.
 */
const SubUnitsEditor: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const popover = usePopover({debugName: 'SubUnitsEditor'}, () => (
    <BasicPopover>
      <SubUnitsPopover layoutP={layoutP} />
    </BasicPopover>
  ))

  return usePrism(() => {
    const sheet = val(layoutP.sheet)
    // Page mode has a fixed grid.
    if (isSheetInPageMode(sheet)) return null
    const subUnits = getStudioSequence(sheet).subUnitsPerUnit
    return (
      <>
        {popover.node}
        <Tooltip content="Frame rate">
          <button
            ref={buttonRef}
            type="button"
            className={styles.fps}
            aria-label="Frame rate"
            data-testid="PlaybackControls-fps"
            data-open={popover.isOpen ? '' : undefined}
            onClick={(e) => popover.toggle(e, buttonRef.current!)}
          >
            {subUnits}
            <span>fps</span>
          </button>
        </Tooltip>
      </>
    )
  }, [layoutP, popover])
}

export default SubUnitsEditor
