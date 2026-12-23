import {
  isSharedSheetId,
  sheetDisplayName,
} from '@unseenco/backstage-shared/utils/sharedObjects'
import {usePrism, useVal} from '@unseenco/backstage/react'
import React, {useLayoutEffect, useMemo, useRef, useState} from 'react'
import mg from './MergeDialog.module.css'
import styles from './UnsavedChangesDialog.module.css'
import {
  ChangeTree,
  CompareHead,
  CompareValue,
  FieldCompare,
  KeyframeCompare,
  on,
  useCollapsedGroups,
  useResizableColumn,
} from './changeCompare'
import {initiallyCollapsed} from '@unseenco/backstage/studio/remoteVersions/changeTree'
import type {CompareSide} from './changeCompare'
import {
  closeUnsavedChanges,
  defaultValueOf,
  sharedValueOf,
  listPendingUnsavedChanges,
  revertUnsavedChanges,
  unsavedChangesDialogOpen,
} from '@unseenco/backstage/studio/remoteVersions/unsavedChangesDialog'
import {
  buildChangeTree,
  describeTrackChange,
  filterChanges,
  groupKeysOf,
  objectLabel,
  summarizeTrackChange,
} from '@unseenco/backstage/studio/remoteVersions/unsavedChanges'
import type {UnsavedChange} from '@unseenco/backstage/studio/remoteVersions/unsavedChanges'
import {formatChangedValue} from '@unseenco/backstage/studio/remoteVersions/changedProps'
import {
  colourToHex,
  compareFields,
  compareKeyframes,
} from '@unseenco/backstage/studio/remoteVersions/merge/describe'
import {isColourValue} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
import {
  Button,
  CloseIcon,
  Dialog,
  IconButton,
  Popover,
  SearchInput,
  SegmentedControl,
} from '@unseenco/backstage/studio/primitives'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import Agent from '@unseenco/backstage/studio/uiComponents/icons/Agent'
import ArrowClockwise from '@unseenco/backstage/studio/uiComponents/icons/ArrowClockwise'

type Kind = 'all' | 'value' | 'keyframes' | 'agent'

/** GSAP clips are animation, like keyframes. */
const isOfKind = (c: UnsavedChange, kind: Kind) =>
  kind === 'all' ||
  (kind === 'agent'
    ? !!c.byAgent
    : kind === 'keyframes'
      ? c.kind === 'keyframes' || c.kind === 'clip'
      : c.kind === kind)

const SIDE_DEFAULT = 210
const SIDE_MIN = 140
const SIDE_MAX = 480

/** Change rows are a fixed height, so long lists render only what's in view. */
const ROW_HEIGHT = 40
/** The table's sticky head. */
const HEAD_HEIGHT = 26
const OVERSCAN = 8
/** Above this many tree rows, sheets start collapsed. */
const TREE_COLLAPSE_AT = 40

const SIDES: CompareSide[] = [
  {side: 'base', title: 'Saved', className: mg.sidePublished},
  {side: 'mine', title: 'Current', className: styles.sideCurrent},
]

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`

// ---------------------------------------------------------------------------
// Values

/**
 * A static value as a cell shows it. No value on a side means no override:
 * the prop is at its shared value or its default (in a variant: at the base
 * value).
 */
function describeValue(
  change: UnsavedChange,
  side: 'before' | 'after',
): {text: string; value?: unknown; none: boolean} {
  const v = change.raw[side]
  if (change.kind === 'clip') {
    return v !== undefined
      ? {text: side === 'before' ? change.from : change.to, none: false}
      : {text: side === 'before' ? 'no clip' : 'removed', none: true}
  }
  if (change.kind === 'created') {
    return v !== undefined
      ? {text: side === 'before' ? change.from : change.to, none: false}
      : {text: side === 'before' ? 'no object' : 'deleted', none: true}
  }
  if (v !== undefined)
    return {text: formatChangedValue(v), value: v, none: false}
  if (change.objectKey === undefined) return {text: 'not set', none: true}
  if (change.path.startsWith('[')) return {text: 'no override', none: true}
  const shared = sharedValueOf(change, side)
  if (shared !== undefined)
    return {
      text: `shared · ${formatChangedValue(shared)}`,
      value: shared,
      none: true,
    }
  const def = defaultValueOf(change)
  return def === undefined
    ? {text: 'default', none: true}
    : {text: `default · ${formatChangedValue(def)}`, value: def, none: true}
}

function trackText(track: unknown, side: 'before' | 'after'): string {
  if (track === undefined)
    return side === 'before' ? 'not sequenced' : 'removed'
  const s = summarizeTrackChange(undefined, track)
  return plural(s.total, 'keyframe')
}

function kindText(change: UnsavedChange): string {
  if (change.kind === 'keyframes')
    return describeTrackChange(
      summarizeTrackChange(change.raw.before, change.raw.after),
    )
  if (change.kind === 'clip')
    return change.raw.before === undefined
      ? 'clip added'
      : change.raw.after === undefined
        ? 'clip removed'
        : 'clip changed'
  if (change.kind === 'created')
    return change.raw.before === undefined
      ? 'object created'
      : change.raw.after === undefined
        ? 'object deleted'
        : 'object’s factory changed'
  if (isSharedSheetId(change.sheetId)) {
    if (change.raw.before === undefined) return 'new shared value'
    return change.raw.after === undefined
      ? 'shared value removed'
      : 'shared value'
  }
  const sheetLevel = change.objectKey === undefined
  if (change.raw.before === undefined)
    return sheetLevel ? 'added' : 'new override'
  if (change.raw.after === undefined)
    return sheetLevel ? 'removed' : 'override removed'
  return sheetLevel ? 'sheet value' : 'static value'
}

function Cell({
  change,
  side,
}: {
  change: UnsavedChange
  side: 'before' | 'after'
}) {
  const sideClass = side === 'before' ? mg.sidePublished : styles.sideCurrent
  if (change.kind === 'keyframes') {
    const track = change.raw[side]
    return (
      <CompareValue
        sideClass={sideClass}
        value={undefined}
        tinted={side === 'after' && track !== undefined}
        missing={trackText(track, side)}
      />
    )
  }
  const d = describeValue(change, side)
  return (
    <div
      role="cell"
      className={cx(mg.value, sideClass)}
      data-tint={on(side === 'after' && !d.none)}
      data-none={on(d.none)}
      title={d.text}
    >
      <ValueText {...d} />
    </div>
  )
}

function ValueText({
  text,
  value,
  none,
}: {
  text: string
  value?: unknown
  none: boolean
}) {
  return (
    <>
      {isColourValue(value) && (
        <i className={mg.swatch} style={{background: colourToHex(value)}} />
      )}
      <span className={none ? styles.noneText : undefined}>{text}</span>
    </>
  )
}

/** On a change an agent made that nobody has edited since. */
const AgentTag = () => (
  <span
    className={styles.agentTag}
    title="Made by an agent, and not edited since"
    data-testid="UnsavedChanges-AgentTag"
  >
    <Agent />
    Agent
  </span>
)

const changeName = (c: UnsavedChange) => `${objectLabel(c)} › ${c.path}`

// ---------------------------------------------------------------------------
// Detail

function Detail({
  change,
  showProject,
}: {
  change: UnsavedChange
  showProject: boolean
}) {
  const where = [
    showProject && change.projectId,
    sheetDisplayName(change.sheetId),
  ]
    .filter(Boolean)
    .join(' › ')
  return (
    <section className={mg.detail} data-testid="UnsavedChanges-Detail">
      <div className={styles.detailHead}>
        <h3 className={mg.detailTitle}>
          {changeName(change)} <span className={mg.kindTag}>{where}</span>{' '}
          {change.byAgent && <AgentTag />}
        </h3>
        <Button
          className={styles.smallButton}
          icon={<ArrowClockwise />}
          onClick={() => revertUnsavedChanges([change])}
          data-testid="UnsavedChanges-RevertOne"
        >
          Revert
        </Button>
      </div>
      {change.kind === 'keyframes' ? (
        <TrackDetail change={change} />
      ) : change.kind === 'clip' ? (
        <ClipDetail change={change} />
      ) : (
        <ValueDetail change={change} />
      )}
    </section>
  )
}

function ValueDetail({change}: {change: UnsavedChange}) {
  const before = describeValue(change, 'before')
  const after = describeValue(change, 'after')
  const note =
    change.kind === 'created'
      ? change.raw.after === undefined
        ? 'The object was deleted with its values and keyframes. Reverting brings them back.'
        : 'Made in Studio by the factory of this name. Reverting removes the object with its values and keyframes.'
      : change.raw.before === undefined
        ? 'The saved state has no override for this prop, so it uses the prop’s default.'
        : change.raw.after === undefined
          ? 'The override was removed, so the prop is back to its default.'
          : undefined
  return (
    <>
      <div
        className={mg.compare}
        style={{gridTemplateColumns: '70px repeat(2, minmax(0, 1fr))'}}
        role="table"
        aria-label="Value"
      >
        <CompareHead first="" sides={SIDES} />
        <div className={mg.compareRow} role="row">
          <span className={mg.fieldName} role="cell">
            value
          </span>
          {[before, after].map((d, i) => (
            <div
              key={i}
              role="cell"
              className={cx(mg.value, SIDES[i].className)}
              data-tint={on(i === 1 && !d.none)}
              data-none={on(d.none)}
              title={d.text}
            >
              <ValueText {...d} />
            </div>
          ))}
        </div>
      </div>
      {note && <p className={styles.note}>{note}</p>}
    </>
  )
}

/** A clip's fields, side by side. */
function ClipDetail({change}: {change: UnsavedChange}) {
  const {before, after} = change.raw
  return (
    <>
      <p className={styles.note}>{kindText(change)}</p>
      <FieldCompare
        rows={compareFields({base: before, theirs: before, mine: after})}
        sides={SIDES}
      />
    </>
  )
}

function TrackDetail({change}: {change: UnsavedChange}) {
  const {before, after} = change.raw
  const rows = compareKeyframes({base: before, theirs: before, mine: after})
  return (
    <>
      <p className={styles.note}>
        {kindText(change)}
        {before === undefined && ': the saved state doesn’t animate this prop.'}
        {after === undefined && ': its keyframes were deleted.'}
      </p>
      {rows && rows.length > 0 && <KeyframeCompare rows={rows} sides={SIDES} />}
    </>
  )
}

// ---------------------------------------------------------------------------
// Rows

/** The rows in view (plus overscan) of a fixed-row-height list. */
function useRowWindow(
  count: number,
  ref: React.RefObject<HTMLDivElement | null>,
): [number, number] {
  const [range, setRange] = useState<[number, number]>([0, 40])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const top = Math.max(0, el.scrollTop - HEAD_HEIGHT)
      const start = Math.max(0, Math.floor(top / ROW_HEIGHT) - OVERSCAN)
      const end = Math.min(
        count,
        Math.ceil((top + el.clientHeight) / ROW_HEIGHT) + OVERSCAN,
      )
      setRange((r) => (r[0] === start && r[1] === end ? r : [start, end]))
    }
    update()
    el.addEventListener('scroll', update, {passive: true})
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [count, ref])
  return range
}

function Row({
  change,
  selected,
  tabbable,
  onSelect,
}: {
  change: UnsavedChange
  selected: boolean
  /** The one row Tab reaches; arrows move from there. */
  tabbable: boolean
  onSelect: () => void
}) {
  return (
    <div
      role="row"
      tabIndex={tabbable ? 0 : -1}
      aria-selected={selected}
      className={cx(mg.row, styles.grid, styles.row)}
      data-testid="UnsavedChanges-Row"
      data-selected={on(selected)}
      data-change-id={change.id}
      onClick={onSelect}
    >
      <div className={mg.changeCell} role="cell">
        <span className={mg.changeName} title={changeName(change)}>
          <span>
            <span className={styles.objectName}>{objectLabel(change)} › </span>
            {change.path}
          </span>
        </span>
        <span className={mg.kindTag}>
          {kindText(change)} {change.byAgent && <AgentTag />}
        </span>
      </div>
      <Cell change={change} side="before" />
      <Cell change={change} side="after" />
      <div role="cell" onClick={(e) => e.stopPropagation()}>
        <IconButton
          label="Revert this change"
          size="sm"
          className={styles.rowRevert}
          onClick={() => revertUnsavedChanges([change])}
        >
          <ArrowClockwise />
        </IconButton>
      </div>
    </div>
  )
}

/**
 * Reverts every change the list shows ("Revert all" when nothing narrows
 * it), after a confirm: it can be undone, but it can be hundreds of changes.
 */
function RevertShownButton({
  changes,
  narrowed,
}: {
  changes: UnsavedChange[]
  narrowed: boolean
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const [confirming, setConfirming] = useState(false)
  const count = plural(changes.length, 'change')
  const revert = () => {
    setConfirming(false)
    revertUnsavedChanges(changes)
  }
  return (
    <>
      <Button
        ref={ref}
        className={mg.smallButton}
        icon={<ArrowClockwise />}
        disabled={changes.length === 0}
        data-testid="UnsavedChanges-RevertShown"
        onClick={() =>
          // One change needs no confirm, as its own Revert doesn't.
          changes.length === 1 ? revert() : setConfirming(true)
        }
      >
        {narrowed
          ? `Revert ${plural(changes.length, 'shown change', 'shown changes')}`
          : 'Revert all'}
      </Button>
      <Popover
        open={confirming}
        onOpenChange={setConfirming}
        anchor={ref}
        finalFocus={ref}
        side="bottom"
        align="end"
        width={300}
        title={narrowed ? `Revert ${count}?` : `Revert all ${count}?`}
        closeButton
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              data-testid="UnsavedChanges-RevertConfirm"
              onClick={revert}
            >
              Revert
            </Button>
          </>
        }
      >
        {narrowed
          ? 'The changes shown go back to the saved state. '
          : 'Every change goes back to the saved state. '}
        Undo (Ctrl+Z) brings them back once this dialog is closed.
      </Popover>
    </>
  )
}

// ---------------------------------------------------------------------------
// Dialog

function UnsavedChangesBody() {
  const changes = usePrism(() => listPendingUnsavedChanges(), [])
  const showProjects = useMemo(
    () => new Set(changes.map((c) => c.projectId)).size > 1,
    [changes],
  )
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [filter, setFilter] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sideWidth, startResize] = useResizableColumn(
    SIDE_DEFAULT,
    SIDE_MIN,
    SIDE_MAX,
  )

  const matching = useMemo(
    () => filterChanges(changes, query),
    [changes, query],
  )
  const ofKind = useMemo(
    () => matching.filter((c) => isOfKind(c, kind)),
    [matching, kind],
  )
  const tree = useMemo(
    () => buildChangeTree(ofKind, {showProjects}),
    [ofKind, showProjects],
  )
  const [collapsed, toggle] = useCollapsedGroups(() =>
    initiallyCollapsed(
      buildChangeTree(changes, {showProjects}),
      TREE_COLLAPSE_AT,
    ),
  )
  const visible = useMemo(
    () =>
      filter === null
        ? ofKind
        : ofKind.filter((c) => groupKeysOf(c).includes(filter)),
    [ofKind, filter],
  )
  const selectedIndex = visible.findIndex((c) => c.id === selectedId)
  const selected = selectedIndex >= 0 ? visible[selectedIndex] : undefined

  const tableRef = useRef<HTMLDivElement>(null)
  const [start, end] = useRowWindow(visible.length, tableRef)

  const select = (index: number) => {
    const c = visible[index]
    if (!c) return
    setSelectedId(c.id)
    const el = tableRef.current
    if (!el) return
    // Keep the row in view, under the sticky head.
    const top = HEAD_HEIGHT + index * ROW_HEIGHT
    if (top - HEAD_HEIGHT < el.scrollTop) el.scrollTop = top - HEAD_HEIGHT
    else if (top + ROW_HEIGHT > el.scrollTop + el.clientHeight)
      el.scrollTop = top + ROW_HEIGHT - el.clientHeight
    requestAnimationFrame(() =>
      el
        .querySelector<HTMLElement>(`[data-change-id="${CSS.escape(c.id)}"]`)
        ?.focus({preventScroll: true}),
    )
  }
  const onTableKey = (e: React.KeyboardEvent) => {
    const at = selectedIndex
    const next =
      e.key === 'ArrowDown'
        ? at + 1
        : e.key === 'ArrowUp'
          ? Math.max(0, at - 1)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? visible.length - 1
              : undefined
    if (next === undefined) return
    e.preventDefault()
    select(Math.min(visible.length - 1, next))
  }

  const counts = {
    all: matching.length,
    value: matching.filter((c) => isOfKind(c, 'value')).length,
    keyframes: matching.filter((c) => isOfKind(c, 'keyframes')).length,
    agent: matching.filter((c) => isOfKind(c, 'agent')).length,
  }
  const objects = new Set(
    changes.map((c) => JSON.stringify([c.projectId, c.sheetId, c.objectKey])),
  ).size
  const sheets = new Set(changes.map((c) => groupKeysOf(c)[1])).size
  const narrowed = visible.length !== changes.length

  return (
    <div className={mg.root}>
      <header className={mg.head}>
        <div className={mg.headText}>
          <h2 className={mg.title} id="UnsavedChanges-Title">
            Unsaved changes
          </h2>
          <div className={mg.meta}>
            Compared with the project’s saved state file. Reverting can be
            undone.
          </div>
        </div>
        <div className={mg.legend} aria-label="Legend">
          <span className={cx(mg.chip, mg.sidePublished)}>Saved</span>
          <span className={cx(mg.chip, styles.sideCurrent)}>Current</span>
        </div>
        <IconButton label="Close" size="sm" onClick={closeUnsavedChanges}>
          <CloseIcon />
        </IconButton>
      </header>

      {changes.length === 0 ? (
        <div className={mg.empty}>
          No changed props: everything matches the saved state.
        </div>
      ) : (
        <div
          className={mg.body}
          style={{gridTemplateColumns: `${sideWidth}px minmax(0, 1fr)`}}
        >
          <nav
            className={cx(mg.side, styles.side)}
            aria-label="Changed objects"
          >
            <SearchInput
              wrapperClassName={styles.search}
              placeholder="Filter changes"
              aria-label="Filter changes"
              data-testid="UnsavedChanges-Filter"
              value={query}
              spellCheck={false}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery('')}
            />
            <ChangeTree
              className={styles.tree}
              tree={tree}
              total={ofKind.length}
              filter={filter}
              onFilter={setFilter}
              collapsed={collapsed}
              onToggle={toggle}
            />
          </nav>
          <div
            className={mg.resizer}
            style={{left: sideWidth - 3}}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize changed objects column"
            onPointerDown={startResize}
          />
          <div className={mg.main}>
            <div className={mg.toolbar}>
              <SegmentedControl
                size="row"
                value={kind}
                onChange={(k: Kind) => setKind(k)}
                aria-label="Show"
                options={[
                  {value: 'all', label: `All (${counts.all})`},
                  {value: 'value', label: `Values (${counts.value})`},
                  {
                    value: 'keyframes',
                    label: `Keyframes (${counts.keyframes})`,
                  },
                  // Stays while chosen, so the way back is where it was.
                  ...(kind === 'agent' || changes.some((c) => c.byAgent)
                    ? [
                        {
                          value: 'agent' as const,
                          label: `Agent (${counts.agent})`,
                        },
                      ]
                    : []),
                ]}
              />
              <span className={mg.spacer} />
              <RevertShownButton changes={visible} narrowed={narrowed} />
            </div>
            <div
              ref={tableRef}
              className={cx(mg.tableWrap, styles.tableWrap)}
              onKeyDown={onTableKey}
            >
              <div
                className={styles.table}
                role="table"
                aria-label="Changes"
                aria-rowcount={visible.length}
              >
                <div
                  className={cx(styles.grid, mg.headRow, styles.headRow)}
                  role="row"
                >
                  <span role="columnheader">Change</span>
                  <span role="columnheader" className={mg.sidePublished}>
                    Saved
                  </span>
                  <span role="columnheader" className={styles.sideCurrent}>
                    Current
                  </span>
                  <span role="columnheader" />
                </div>
                <div style={{height: start * ROW_HEIGHT}} />
                {visible.slice(start, end).map((c, i) => (
                  <Row
                    key={c.id}
                    change={c}
                    selected={c.id === selectedId}
                    tabbable={
                      c.id === selectedId || (!selected && start + i === 0)
                    }
                    onSelect={() => setSelectedId(c.id)}
                  />
                ))}
                <div style={{height: (visible.length - end) * ROW_HEIGHT}} />
                {visible.length === 0 && (
                  <div className={mg.empty}>No changes match this filter.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {selected && <Detail change={selected} showProject={showProjects} />}

      <footer className={mg.foot}>
        <span className={mg.counts}>
          <b>{plural(changes.length, 'change')}</b> ·{' '}
          {plural(objects, 'object')} · {plural(sheets, 'sheet')}
        </span>
        <Button variant="ghost" onClick={closeUnsavedChanges}>
          Close
        </Button>
      </footer>
    </div>
  )
}

/** Every unsaved change, grouped; opened from the toolbar's unsaved count. */
export default function UnsavedChangesDialog() {
  const open = useVal(unsavedChangesDialogOpen.pointer)
  if (!open) return null
  return (
    <Dialog
      open
      bare
      onOpenChange={(o) => !o && closeUnsavedChanges()}
      width="1100px"
      height="calc(100vh / var(--studio-scale, 1) - 48px)"
      aria-labelledby="UnsavedChanges-Title"
      data-testid="UnsavedChangesDialog"
    >
      <UnsavedChangesBody />
    </Dialog>
  )
}
