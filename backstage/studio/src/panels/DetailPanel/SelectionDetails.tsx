import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import uniqueKeyForAnyObject from '@unseenco/backstage-shared/utils/uniqueKeyForAnyObject'
import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import {selectionMenuItemsD} from '@unseenco/backstage/studio/panels/OutlinePanel/objectMenuItems'
import {matchesOutlineQuery} from '@unseenco/backstage/studio/panels/OutlinePanel/outlineSearchMatcher'
import React, {useState} from 'react'
import DetailHead from './DetailHead'
import styles from './DetailPanel.module.css'
import {
  DetailFilterField,
  propSubtreeMatches,
  useDetailFilterQuery,
} from './detailFilter'
import {TwistIcon} from './DeterminePropEditorForDetail/DetailCompoundPropEditor'
import rowStyles from './DeterminePropEditorForDetail/detailRows.module.css'
import ObjectDetails from './ObjectDetails'

/** Each open section follows the playhead, so only the first few start open. */
const OPEN_AT_FIRST = 3
const MAX_SECTIONS = 20

const hasMatchingProps = (query: string, config: PropTypeConfig) =>
  config.type === 'compound' &&
  Object.entries(config.props).some(([key, sub]) =>
    propSubtreeMatches(query, key, sub),
  )

const Section: React.FC<{
  name: string
  /** Said quietly after the name. */
  note?: string
  isOpen: boolean
  onToggle: (e: React.MouseEvent) => void
  children: React.ReactNode
}> = ({name, note, isOpen, onToggle, children}) => (
  <section className={styles.sec} data-testid="DetailPanel-Section">
    <div className={styles.secBar}>
      <button
        type="button"
        className={styles.secHead}
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <TwistIcon />
        <b>{name}</b>
        {note && <span>{note}</span>}
      </button>
    </div>
    {isOpen && children}
  </section>
)

/** Several selected objects: one head and filter, and a section for each. */
const SelectionDetails: React.FC<{objects: SheetObject[]}> = ({objects}) => {
  const [toggled, setToggled] = useState<ReadonlyMap<unknown, boolean>>(
    new Map(),
  )
  const query = useDetailFilterQuery()
  const filtering = query !== ''
  const menuItems = useVal(selectionMenuItemsD)

  const shown = objects.slice(0, MAX_SECTIONS)
  const sections = usePrism(
    () =>
      shown.map((obj) => {
        const {template, address} = obj
        const nameMatched =
          filtering && matchesOutlineQuery(query, address.objectKey)
        return {
          obj,
          typeLabel: val(template.typeLabelPointer),
          nameMatched,
          isMatch:
            nameMatched ||
            [obj, ...val(template.showPropsOfPointer)].some((source) =>
              hasMatchingProps(query, val(source.template.configPointer)),
            ),
        }
      }),
    [objects, query],
  ).filter(({isMatch}) => !filtering || isMatch)

  const isOnSeveralSheets = objects.some(
    ({sheet}) => sheet !== objects[0].sheet,
  )
  const isOpen = (obj: SheetObject) =>
    filtering || (toggled.get(obj) ?? shown.indexOf(obj) < OPEN_AT_FIRST)

  const toggle = (obj: SheetObject, all: boolean) => {
    const next = !isOpen(obj)
    setToggled(
      new Map([
        ...toggled,
        ...(all ? shown : [obj]).map((o) => [o, next] as const),
      ]),
    )
  }

  const hiddenCount = objects.length - shown.length

  return (
    <>
      <DetailHead path={[`${objects.length} objects`]} actions={menuItems} />
      <div className={rowStyles.filter}>
        <DetailFilterField />
      </div>
      {sections.map(({obj, typeLabel, nameMatched}) => (
        <Section
          key={uniqueKeyForAnyObject(obj)}
          name={sheetObjectDisplayName(obj.address.objectKey)}
          note={[isOnSeveralSheets && obj.address.sheetId, typeLabel]
            .filter(Boolean)
            .join(' · ')}
          isOpen={isOpen(obj)}
          onToggle={(e) => toggle(obj, e.shiftKey)}
        >
          <ObjectDetails obj={obj} inSection nameMatched={nameMatched} />
        </Section>
      ))}
      {filtering && sections.length === 0 && (
        <p className={styles.secNote}>No matching properties</p>
      )}
      {hiddenCount > 0 && (
        <p className={styles.secNote}>and {hiddenCount} more</p>
      )}
    </>
  )
}

export default SelectionDetails
