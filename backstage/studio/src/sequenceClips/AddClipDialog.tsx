import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {isGsapSheetObjectKey} from '@unseenco/backstage-shared/sequence/trackData'
import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import {
  Button,
  Checkbox,
  Dialog,
  FieldLabel,
  ScrollArea,
  SearchInput,
  SegmentedControl,
} from '@unseenco/backstage/studio/primitives'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import React, {useId, useRef, useState} from 'react'
import {addClipRequest, closeAddClipDialog} from './addClipRequest'
import {canPlayClipSource, listClipSourceOptions} from './clipModel'
import type {ClipSourceOption} from './clipModel'
import {addClipsAtPlayhead, isPageModeSheet} from './editClips'
import styles from './SequenceClips.module.css'

/** "Add animation from…": picks what plays, and where else to add it. */
const AddClipDialog: React.FC = () => {
  const request = useVal(addClipRequest.pointer)
  return request ? <Content obj={request.obj} /> : null
}

const Content: React.FC<{obj: SheetObject}> = ({obj}) => {
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<ClipSourceOption>()
  const [mode, setMode] = useState<'replace' | 'add'>('replace')
  const [others, setOthers] = useState<SheetObject[]>([])
  const [stagger, setStagger] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)
  const staggerId = useId()

  const {options, isPageMode} = usePrism(
    () => ({
      options: listClipSourceOptions(obj).map((option) => ({
        ...option,
        unit: isPageModeSheet(obj, option.source.sheetId) ? '%' : 's',
      })),
      isPageMode: isSheetInPageMode(obj.sheet),
    }),
    [obj],
  )
  // The other objects on the sheet that the picked animation can play on.
  const candidates = usePrism(
    () =>
      picked
        ? Object.values(val(obj.sheet.objectsP)).filter(
            (o): o is SheetObject =>
              !!o &&
              o !== obj &&
              !isGsapSheetObjectKey(o.address.objectKey) &&
              o.address.objectKey !== picked.source.objectKey &&
              canPlayClipSource(o, picked.source),
          )
        : [],
    [obj, picked],
  )

  const targets = [obj, ...others.filter((o) => candidates.includes(o))]
  const clipMode: SequenceClipTrack['mode'] =
    mode === 'add' && picked?.canAdd ? 'add' : 'replace'

  const add = (option: ClipSourceOption) => {
    closeAddClipDialog()
    addClipsAtPlayhead(targets, option.source, {
      mode: option === picked ? clipMode : 'replace',
      stagger: targets.length > 1 ? stagger : 0,
    })
  }

  const shown = options.filter(({label}) => matchesOutlineQuery(query, label))
  const bySheet = new Map<string, typeof shown>()
  for (const option of shown) {
    const group = option.isSelf ? 'This object' : option.source.sheetId
    bySheet.set(group, [...(bySheet.get(group) ?? []), option])
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && closeAddClipDialog()}
      initialFocus={searchRef}
      width={380}
      closeButton
      title={`Add animation to ${sheetObjectDisplayName(obj.address.objectKey)}`}
      data-testid="AddClipDialog"
      footer={
        <>
          <Button variant="quiet" onClick={closeAddClipDialog}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!picked}
            onClick={() => picked && add(picked)}
          >
            {targets.length > 1 ? `Add ${targets.length} clips` : 'Add clip'}
          </Button>
        </>
      }
    >
      <div className={styles.picker}>
        {options.length === 0 ? (
          <p className={styles.help}>
            No other object has keyframes on a prop that this one has too.
            Animate one first, on any sheet.
          </p>
        ) : (
          <>
            <SearchInput
              ref={searchRef}
              placeholder="Filter animations"
              aria-label="Filter animations"
              value={query}
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery('')}
            />
            <ScrollArea viewportClassName={styles.sources}>
              <div role="radiogroup" aria-label="Animation">
                {[...bySheet].map(([sheetId, group]) => (
                  <section key={sheetId}>
                    <h4 className={styles.sheet}>{sheetId}</h4>
                    {group.map((option) => (
                      <button
                        key={option.label}
                        type="button"
                        role="radio"
                        aria-checked={option.label === picked?.label}
                        className={styles.source}
                        onClick={() => setPicked(option)}
                        onDoubleClick={() => add(option)}
                      >
                        <span className={styles.sourceName}>
                          {option.label.slice(
                            option.source.sheetId.length + ' / '.length,
                          )}
                        </span>
                        <span className={styles.sourceInfo}>
                          {`${option.propCount} ${
                            option.propCount === 1 ? 'prop' : 'props'
                          } · ${(option.extent.to - option.extent.from).toFixed(2)}${option.unit}`}
                        </span>
                      </button>
                    ))}
                  </section>
                ))}
                {shown.length === 0 && (
                  <p className={styles.help}>No animation matches.</p>
                )}
              </div>
            </ScrollArea>
            {picked?.canAdd && (
              <SegmentedControl
                aria-label="How the clip applies"
                className={styles.modes}
                value={mode}
                onChange={(m) => setMode(m as typeof mode)}
                options={[
                  {value: 'replace', label: 'Replace values'},
                  {value: 'add', label: 'Add to values'},
                ]}
              />
            )}
            {candidates.length > 0 && (
              <div>
                <FieldLabel aside={`${targets.length - 1} picked`}>
                  Also add to
                </FieldLabel>
                <ScrollArea viewportClassName={styles.others}>
                  {candidates.map((o) => (
                    <label key={o.address.objectKey} className={styles.other}>
                      <Checkbox
                        checked={others.includes(o)}
                        onCheckedChange={(checked) =>
                          setOthers(
                            checked
                              ? [...others, o]
                              : others.filter((other) => other !== o),
                          )
                        }
                      />
                      {sheetObjectDisplayName(o.address.objectKey)}
                    </label>
                  ))}
                </ScrollArea>
              </div>
            )}
            {targets.length > 1 && (
              <div className={styles.pair}>
                <div>
                  <FieldLabel htmlFor={staggerId}>Stagger</FieldLabel>
                  <BasicNumberInput
                    id={staggerId}
                    value={stagger}
                    temporarilySetValue={setStagger}
                    discardTemporaryValue={() => {}}
                    permanentlySetValue={setStagger}
                    isValid={(v) => isFinite(v) && v >= 0}
                    range={[0, Infinity]}
                    nudge={({deltaX}) => deltaX * 0.01}
                    unit={isPageMode ? '%' : 's'}
                  />
                </div>
                <p className={styles.help}>
                  Each clip starts this much after the one before.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}

export default AddClipDialog
