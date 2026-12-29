import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {
  Button,
  Dialog,
  ScrollArea,
  SearchInput,
} from '@unseenco/backstage/studio/primitives'
import React, {useRef, useState} from 'react'
import {addSheetClipRequest, closeAddSheetClipDialog} from './addClipRequest'
import {listSheetClipOptions} from './clipModel'
import {addSheetClipAtPlayhead} from './editClips'
import styles from './SequenceClips.module.css'

/** "Add sheet…": picks another sheet, to play its sequence on this one's. */
const AddSheetClipDialog: React.FC = () => {
  const sheet = usePrism(() => val(addSheetClipRequest.pointer)?.sheet, [])
  return sheet ? <Content sheet={sheet} /> : null
}

const Content: React.FC<{sheet: Sheet}> = ({sheet}) => {
  const {sheetId} = sheet.address
  const [query, setQuery] = useState('')
  const [pickedId, setPickedId] = useState<string>()
  const searchRef = useRef<HTMLInputElement>(null)
  const options = usePrism(
    () => listSheetClipOptions(sheet.project, sheetId),
    [sheet, sheetId],
  )
  const picked = options.find((o) => o.sheetId === pickedId && !o.isLoop)
  const shown = options.filter((o) => matchesOutlineQuery(query, o.sheetId))

  const add = (childId: string) => {
    closeAddSheetClipDialog()
    addSheetClipAtPlayhead(sheet, childId)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && closeAddSheetClipDialog()}
      initialFocus={searchRef}
      width={380}
      closeButton
      title={`Add a sheet to ${sheetId}`}
      data-testid="AddSheetClipDialog"
      footer={
        <>
          <Button variant="quiet" onClick={closeAddSheetClipDialog}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!picked}
            onClick={() => picked && add(picked.sheetId)}
          >
            Add clip
          </Button>
        </>
      }
    >
      <div className={styles.picker}>
        {options.length === 0 ? (
          <p className={styles.help}>This project has no other sheets.</p>
        ) : (
          <>
            <p className={styles.help}>
              Plays the sheet’s whole sequence on this timeline.
            </p>
            <SearchInput
              ref={searchRef}
              placeholder="Filter sheets"
              aria-label="Filter sheets"
              value={query}
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery('')}
            />
            <ScrollArea viewportClassName={styles.sources}>
              <div role="radiogroup" aria-label="Sheet">
                {shown.map((option) => (
                  <button
                    key={option.sheetId}
                    type="button"
                    role="radio"
                    aria-checked={option === picked}
                    disabled={option.isLoop}
                    className={styles.source}
                    onClick={() => setPickedId(option.sheetId)}
                    onDoubleClick={() => add(option.sheetId)}
                  >
                    <span className={styles.sourceName}>{option.sheetId}</span>
                    <span className={styles.sourceInfo}>
                      {option.isLoop
                        ? `plays ${sheetId}`
                        : `${option.length.toFixed(2)}${option.isPageMode ? '%' : 's'}`}
                    </span>
                  </button>
                ))}
                {shown.length === 0 && (
                  <p className={styles.help}>No sheet matches.</p>
                )}
              </div>
            </ScrollArea>
          </>
        )}
      </div>
    </Dialog>
  )
}

export default AddSheetClipDialog
