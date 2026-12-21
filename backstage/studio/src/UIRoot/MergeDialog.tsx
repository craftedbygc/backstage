import {useVal} from '@unseenco/backstage/react'
import React, {useMemo, useState} from 'react'
import styles from './MergeDialog.module.css'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import {
  basedOn,
  shortRevision,
} from '@unseenco/backstage/studio/remoteVersions/basedOn'
import type {
  MergeChange,
  MergePick,
} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
import {
  isColourValue,
  jsonEqual,
  unresolvedCount,
} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
import {
  colourToHex,
  compareFields,
  compareKeyframes,
  formatTime,
  formatValue,
  keyframeShape,
  keyframesOf,
  summarizeSide,
  trackKeyframes,
} from '@unseenco/backstage/studio/remoteVersions/merge/describe'
import type {
  FieldRow,
  KeyframeRow,
} from '@unseenco/backstage/studio/remoteVersions/merge/describe'
import {
  applyMergeSession,
  closeMerge,
  downloadMergedJson,
  mergeSession,
  pickAllChanges,
  restoreAutoMerge,
  setMergePick,
} from '@unseenco/backstage/studio/remoteVersions/mergeSession'
import type {MergeSession} from '@unseenco/backstage/studio/remoteVersions/mergeSession'
import type {SegmentedOption} from '@unseenco/backstage/studio/primitives'
import {relativeTime} from '@unseenco/backstage/studio/remoteVersions/relativeTime'
import {
  Button,
  CloseIcon,
  Dialog,
  IconButton,
  SegmentedControl,
} from '@unseenco/backstage/studio/primitives'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

type Ready = Extract<MergeSession, {type: 'ready'}>
type Side = 'base' | 'theirs' | 'mine'
type Tab = 'all' | 'conflicts' | 'unresolved'

// ---------------------------------------------------------------------------
// Value formatting: see remoteVersions/merge/describe.ts

/** The colour to swatch for this side, if its value is (or keys) a colour. */
function sideColour(change: MergeChange, side: Side): string | undefined {
  const v = change[side]
  if (isColourValue(v)) return colourToHex(v)
  const kfs = change.kind === 'keyframe' ? keyframesOf(v) : undefined
  const kfValue = kfs?.[0]?.value
  return isColourValue(kfValue) ? colourToHex(kfValue) : undefined
}

const asRecord = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined

// ---------------------------------------------------------------------------
// Labels and tree

const SHEET_SETTINGS = '(sheet)'

const propLabel = (c: MergeChange) => (c.path.prop ?? []).join('.')

function changeLabel(c: MergeChange): string {
  const parts: string[] = []
  if (c.path.objectKey) parts.push(c.path.objectKey)
  const prop = propLabel(c)
  if (prop) parts.push(prop)
  if (parts.length === 0)
    return c.path.field
      ? c.path.field
      : c.kind === 'sequenceLength'
      ? 'Sequence length'
      : 'Sheet settings'
  return parts.join(' › ')
}

function keyframePosition(c: MergeChange): string {
  for (const v of [c.theirs, c.mine, c.base]) {
    const p = asRecord(v)?.position
    if (typeof p === 'number') return formatTime(p)
  }
  return '?'
}

function kindTag(c: MergeChange): string {
  switch (c.kind) {
    case 'keyframe':
      return `keyframe at ${keyframePosition(c)}`
    case 'track':
      return 'track'
    case 'gsapClip':
      return 'GSAP clip'
    case 'sequenceLength':
      return 'sequence length'
    case 'object':
      return c.op === 'add'
        ? 'object added'
        : c.op === 'remove'
        ? 'object removed'
        : 'object'
    case 'other':
      return `other: ${c.path.field ?? ''}`
    default:
      return 'static value'
  }
}

type TreeNode = {
  key: string
  label: string
  count: number
  unresolved: boolean
  children: TreeNode[]
}

/** Filter keys of a change, shallow to deep: sheet, sheet/object, sheet/object/prop. */
function chainKeys(c: MergeChange): string[] {
  const sheet = JSON.stringify([c.path.sheetId])
  const keys = [sheet]
  const obj = c.path.objectKey ?? SHEET_SETTINGS
  keys.push(JSON.stringify([c.path.sheetId, obj]))
  const prop = propLabel(c)
  if (prop) keys.push(JSON.stringify([c.path.sheetId, obj, prop]))
  return keys
}

function buildTree(changes: MergeChange[]): TreeNode[] {
  const nodes = new Map<string, TreeNode>()
  const roots: TreeNode[] = []
  for (const c of changes) {
    const labels = [
      c.path.sheetId,
      c.path.objectKey ?? SHEET_SETTINGS,
      propLabel(c),
    ]
    chainKeys(c).forEach((key, i, all) => {
      let node = nodes.get(key)
      if (!node) {
        node = {
          key,
          label:
            i === 1 && labels[1] === SHEET_SETTINGS
              ? 'Sheet settings'
              : labels[i],
          count: 0,
          unresolved: false,
          children: [],
        }
        nodes.set(key, node)
        if (i === 0) roots.push(node)
        else nodes.get(all[i - 1])!.children.push(node)
      }
      node.count++
      if (c.pick === null) node.unresolved = true
    })
  }
  return roots
}

// ---------------------------------------------------------------------------
// Pieces

/** Each side's colour class (sets --c). */
const SIDE_DEFAULT = 190
const SIDE_MIN = 120
const SIDE_MAX = 480

const SIDE_CLASS: Record<Side, string> = {
  base: styles.sidePublished,
  theirs: styles.sideRemote,
  mine: styles.sideLocal,
}

const SIDES: Array<[Side, string]> = [
  ['base', 'Published'],
  ['theirs', 'Remote'],
  ['mine', 'Local'],
]

const on = (b: boolean) => (b ? '' : undefined)

function Swatch({colour}: {colour: string}) {
  return <i className={styles.swatch} style={{background: colour}} />
}

/** A change's value on one side, tinted in that side's colour when it changed. */
function Value({
  change,
  side,
  tinted,
}: {
  change: MergeChange
  side: Side
  tinted?: boolean
}) {
  const text = summarizeSide(change, side)
  const swatch = sideColour(change, side)
  return (
    <div
      role="cell"
      className={cx(styles.value, SIDE_CLASS[side])}
      data-tint={on(!!tinted)}
      data-none={on(change[side] === undefined)}
      title={text}
    >
      {swatch && <Swatch colour={swatch} />}
      <span>{text}</span>
    </div>
  )
}

function CompareValue({
  value,
  side,
  tinted,
  note,
  missing,
}: {
  value: unknown
  side: Side
  tinted: boolean
  note?: string
  /** What to show when this side has no value. */
  missing?: string
}) {
  const text = missing ?? formatValue(value)
  return (
    <div
      role="cell"
      className={cx(styles.value, SIDE_CLASS[side])}
      data-tint={on(tinted)}
      data-none={on(missing !== undefined && !tinted)}
      title={text}
    >
      {missing === undefined && isColourValue(value) && (
        <Swatch colour={colourToHex(value)} />
      )}
      <span>
        {text}
        {note ? ` · ${note}` : ''}
      </span>
    </div>
  )
}

function CompareHead({first}: {first: string}) {
  return (
    <div className={styles.compareRow} role="row">
      <span className={styles.compareHead} role="columnheader">
        {first}
      </span>
      {SIDES.map(([side, title]) => (
        <span
          key={side}
          className={cx(styles.compareHead, SIDE_CLASS[side])}
          role="columnheader"
        >
          {title}
        </span>
      ))}
    </div>
  )
}

/** Field by field: what differs is lined up, the rest folds away. */
function FieldCompare({rows}: {rows: FieldRow[]}) {
  const [showSame, setShowSame] = useState(false)
  const same = rows.filter((r) => !r.differs)
  const shown = showSame ? rows : rows.filter((r) => r.differs)
  return (
    <>
      <div className={styles.compare} role="table" aria-label="Fields">
        <CompareHead first="Field" />
        {shown.map((r) => (
          <div
            key={r.path}
            className={styles.compareRow}
            role="row"
            data-dim={on(!r.differs)}
          >
            <span className={styles.fieldName} role="cell" title={r.path}>
              {r.path}
            </span>
            {SIDES.map(([side]) => (
              <CompareValue
                key={side}
                side={side}
                value={r[side]}
                tinted={side !== 'base' && !jsonEqual(r[side], r.base)}
              />
            ))}
          </div>
        ))}
      </div>
      {same.length > 0 && (
        <button
          type="button"
          className={styles.link}
          onClick={() => setShowSame((v) => !v)}
        >
          {showSame
            ? 'Hide unchanged fields'
            : `Show ${same.length} unchanged ${
                same.length === 1 ? 'field' : 'fields'
              }`}
        </button>
      )}
    </>
  )
}

/**
 * Keyframes on a shared timeline, one lane per side, then a table lined up by
 * time. A keyframe that differs from published is ringed on its lane and
 * tinted in the table; a dashed line marks the changed keyframe's time.
 */
function KeyframeCompare({
  rows,
  focus,
}: {
  rows: KeyframeRow[]
  /** A keyframe change: its time, shown against the rest of the track. */
  focus?: number
}) {
  const end = Math.max(1e-6, ...rows.map((r) => r.position))
  const pct = (t: number) => `${(t / end) * 100}%`
  const changed = (r: KeyframeRow, side: Side) =>
    side !== 'base' && !jsonEqual(r[side] ?? null, r.base ?? null)
  const cellNote = (r: KeyframeRow, side: Side) => {
    const k = r[side]
    const base = r.base
    if (!k || side === 'base' || !base) return undefined
    return jsonEqual(k.value, base.value) &&
      !jsonEqual(keyframeShape(k), keyframeShape(base))
      ? 'easing'
      : undefined
  }
  return (
    <>
      <div className={styles.lanes} aria-hidden>
        {SIDES.map(([side, title]) => (
          <React.Fragment key={side}>
            <span className={cx(styles.laneLabel, SIDE_CLASS[side])}>
              {title}
            </span>
            <div className={cx(styles.lane, SIDE_CLASS[side])}>
              {focus !== undefined && (
                <span className={styles.laneFocus} style={{left: pct(focus)}} />
              )}
              {rows.map((r) =>
                r[side] ? (
                  <i
                    key={r.position}
                    className={styles.laneKey}
                    style={{left: pct(r.position)}}
                    data-differs={on(changed(r, side))}
                    title={`${formatTime(r.position)} · ${formatValue(
                      r[side]!.value,
                    )}`}
                  />
                ) : null,
              )}
            </div>
          </React.Fragment>
        ))}
        <span />
        <div className={styles.axis}>
          <span>0s</span>
          <span>{formatTime(end)}</span>
        </div>
      </div>
      <div className={styles.compare} role="table" aria-label="Keyframes">
        <CompareHead first="Time" />
        {rows.map((r) => (
          <div
            key={r.position}
            className={styles.compareRow}
            role="row"
            data-dim={on(!r.differs)}
          >
            <span className={styles.fieldName} role="cell">
              {formatTime(r.position)}
            </span>
            {SIDES.map(([side]) => {
              const k = r[side]
              const tinted = changed(r, side)
              return (
                <CompareValue
                  key={side}
                  side={side}
                  value={k?.value}
                  tinted={tinted}
                  note={cellNote(r, side)}
                  missing={k ? undefined : tinted ? 'removed' : '—'}
                />
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}

function DetailPane({change, session}: {change: MergeChange; session: Ready}) {
  const values = {base: change.base, theirs: change.theirs, mine: change.mine}
  // A keyframe is shown on its whole track, on every side.
  const focus =
    change.kind === 'keyframe'
      ? keyframesOf(change.theirs ?? change.mine ?? change.base)?.[0]?.position
      : undefined
  const track = (state: Ready['base']) => ({
    keyframes: trackKeyframes(state, change.path) ?? [],
  })
  const keyframeRows =
    change.kind === 'keyframe'
      ? compareKeyframes({
          base: track(session.base),
          theirs: track(session.theirs),
          mine: track(session.mine),
        })
      : change.kind === 'track'
      ? compareKeyframes(values)
      : undefined
  return (
    <ScrollArea orientation="both" className={styles.detailScroll}>
      <section className={styles.detail} data-testid="MergeDialog-Detail">
        <h3 className={styles.detailTitle}>
          {changeLabel(change)}{' '}
          <span className={styles.kindTag}>{kindTag(change)}</span>
        </h3>
        {keyframeRows ? (
          <KeyframeCompare rows={keyframeRows} focus={focus} />
        ) : (
          <FieldCompare rows={compareFields(values)} />
        )}
      </section>
    </ScrollArea>
  )
}

const PICK_OPTIONS: Array<SegmentedOption<MergePick>> = [
  {
    value: 'theirs',
    label: 'Remote',
    className: cx(styles.pickOption, styles.sideRemote),
  },
  {
    value: 'mine',
    label: 'Local',
    className: cx(styles.pickOption, styles.sideLocal),
  },
  {
    value: 'base',
    label: 'Published',
    className: cx(styles.pickOption, styles.sidePublished),
  },
]

/** Which side a row takes. A conflict has none until one is picked. */
function PickControl({change}: {change: MergeChange}) {
  return (
    // Picking a side doesn't open the row's detail.
    <div role="cell" onClick={(e) => e.stopPropagation()}>
      <SegmentedControl
        allowEmpty
        size="row"
        value={change.pick}
        onChange={(pick: MergePick) => setMergePick(change.id, pick)}
        options={PICK_OPTIONS}
        aria-label="Use value from"
        className={cx(styles.pick, change.pick === null && styles.need)}
      />
    </div>
  )
}

function TreeButton({
  depth,
  label,
  count,
  unresolved,
  active,
  onClick,
}: {
  depth: number
  label: string
  count: number
  unresolved?: boolean
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={styles.treeNode}
      style={{'--d': depth} as React.CSSProperties}
      data-on={on(active)}
      aria-pressed={active}
      onClick={onClick}
    >
      <span className={styles.treeName} title={label}>
        {label}
      </span>
      {unresolved && (
        <i
          className={styles.unresolvedDot}
          role="img"
          aria-label="Has unresolved conflicts"
        />
      )}
      <span className={styles.treeCount}>{count}</span>
    </button>
  )
}

function TreeItems({
  nodes,
  depth,
  filter,
  onSelect,
}: {
  nodes: TreeNode[]
  depth: number
  filter: string | null
  onSelect: (key: string | null) => void
}) {
  return (
    <>
      {nodes.map((n) => (
        <React.Fragment key={n.key}>
          <TreeButton
            depth={depth}
            label={n.label}
            count={n.count}
            unresolved={n.unresolved}
            active={filter === n.key}
            onClick={() => onSelect(filter === n.key ? null : n.key)}
          />
          <TreeItems
            nodes={n.children}
            depth={depth + 1}
            filter={filter}
            onSelect={onSelect}
          />
        </React.Fragment>
      ))}
    </>
  )
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

// ---------------------------------------------------------------------------
// Dialog

function MergeReady({session}: {session: Ready}) {
  const {plan, version, mine, applying} = session
  const [tab, setTab] = useState<Tab>('all')
  const [sideWidth, setSideWidth] = useState(SIDE_DEFAULT)
  const [filter, setFilter] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const unresolved = unresolvedCount(plan)
  const tree = useMemo(() => buildTree(plan.changes), [plan.changes])
  const conflictCount = plan.changes.filter((c) => c.side === 'conflict').length

  const visible = plan.changes.filter((c) => {
    if (tab === 'conflicts' && c.side !== 'conflict') return false
    if (tab === 'unresolved' && c.pick !== null) return false
    if (filter && !chainKeys(c).includes(filter)) return false
    return true
  })
  const selected = plan.changes.find((c) => c.id === selectedId)

  const based = basedOn(version.baseRevision, mine.revisionHistory)
  const basedText =
    based.kind === 'same'
      ? `Based on ${shortRevision(based.revision)} · up to date with local`
      : based.kind === 'behind'
      ? `Based on ${shortRevision(based.revision)} · ${based.revisionsBehind} ${
          based.revisionsBehind === 1 ? 'rev' : 'revs'
        } behind local`
      : based.kind === 'older'
      ? `Based on ${shortRevision(based.revision)} · older than local history`
      : null
  let host: string | undefined
  try {
    host = version.source.url ? new URL(version.source.url).host : undefined
  } catch {
    host = undefined
  }
  const meta = [
    version.author.name,
    host,
    relativeTime(version.createdAt),
    basedText,
  ].filter(Boolean)

  const blocked = unresolved > 0 || !!applying

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const startX = e.clientX
    const startW = sideWidth
    const move = (ev: PointerEvent) =>
      setSideWidth(
        Math.min(
          SIDE_MAX,
          Math.max(SIDE_MIN, Math.round(startW + ev.clientX - startX)),
        ),
      )
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  // Each bulk action is off while the picks already match what it would do.
  const bulkState = {
    allTheirs: plan.changes.every((c) => c.pick === 'theirs'),
    allMine: plan.changes.every((c) => c.pick === 'mine'),
    auto: plan.changes.every(
      (c) =>
        c.pick ===
        (c.side === 'conflict' ? null : c.side === 'mine' ? 'mine' : 'theirs'),
    ),
  }

  return (
    <Dialog
      open
      bare
      // Escape closes it, unless it's applying; the backdrop doesn't.
      onOpenChange={(open) => !open && !applying && closeMerge()}
      disablePointerDismissal
      width="1200px"
      height="calc(100vh - 48px)"
      aria-labelledby="MergeDialog-Title"
      data-testid="MergeDialog"
    >
      <div className={styles.root}>
        <header className={styles.head}>
          <div className={styles.headText}>
            <h2 className={styles.title} id="MergeDialog-Title">
              Merge {version.label}
            </h2>
            <div className={styles.meta} title={meta.join(' · ')}>
              {meta.join(' · ')}
            </div>
          </div>
          <div className={styles.legend} aria-label="Legend">
            <span className={cx(styles.chip, styles.sideRemote)}>Remote</span>
            <span className={cx(styles.chip, styles.sideLocal)}>Local</span>
            <span className={cx(styles.chip, styles.sidePublished)}>
              Published
            </span>
          </div>
          <IconButton
            label="Close"
            size="sm"
            disabled={!!applying}
            onClick={closeMerge}
          >
            <CloseIcon />
          </IconButton>
        </header>

        {plan.changes.length === 0 ? (
          <div className={styles.empty}>
            Nothing to merge: this version matches your local state.
          </div>
        ) : (
          <div
            className={styles.body}
            style={{gridTemplateColumns: `${sideWidth}px minmax(0, 1fr)`}}
          >
            <ScrollArea
              orientation="both"
              viewportClassName={styles.side}
              role="navigation"
              aria-label="Changed objects"
            >
              <TreeButton
                depth={0}
                label="All"
                count={plan.changes.length}
                active={filter === null}
                onClick={() => setFilter(null)}
              />
              <TreeItems
                nodes={tree}
                depth={0}
                filter={filter}
                onSelect={setFilter}
              />
            </ScrollArea>
            <div
              className={styles.resizer}
              style={{left: sideWidth - 3}}
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize changed objects column"
              onPointerDown={startResize}
            />
            <div className={styles.main}>
              <div className={styles.toolbar}>
                <SegmentedControl
                  size="row"
                  value={tab}
                  onChange={(t: Tab) => setTab(t)}
                  aria-label="Show"
                  options={[
                    {value: 'all', label: `All (${plan.changes.length})`},
                    {value: 'conflicts', label: `Conflicts (${conflictCount})`},
                    {value: 'unresolved', label: `Unresolved (${unresolved})`},
                  ]}
                />
                <span className={styles.spacer} />
                <Button
                  tone="remote"
                  className={styles.smallButton}
                  disabled={!!applying || bulkState.allTheirs}
                  onClick={() => pickAllChanges('theirs')}
                >
                  Accept theirs
                </Button>
                <Button
                  tone="local"
                  className={styles.smallButton}
                  disabled={!!applying || bulkState.allMine}
                  onClick={() => pickAllChanges('mine')}
                >
                  Accept mine
                </Button>
                <Button
                  className={styles.smallButton}
                  disabled={!!applying || bulkState.auto}
                  onClick={restoreAutoMerge}
                >
                  Restore auto-merge
                </Button>
              </div>
              <ScrollArea
                orientation="both"
                className={styles.tableScroll}
                viewportClassName={styles.tableWrap}
              >
                <div className={styles.table} role="table" aria-label="Changes">
                  <div className={cx(styles.grid, styles.headRow)} role="row">
                    <span role="columnheader">Change</span>
                    <span role="columnheader">Published</span>
                    <span role="columnheader">Remote</span>
                    <span role="columnheader">Local</span>
                    <span role="columnheader">Use</span>
                  </div>
                  {visible.map((c) => (
                    <div
                      key={c.id}
                      role="row"
                      tabIndex={0}
                      aria-selected={selectedId === c.id}
                      className={cx(styles.grid, styles.row)}
                      data-testid="MergeDialog-Row"
                      data-change-id={c.id}
                      data-selected={on(selectedId === c.id)}
                      data-unresolved={on(c.pick === null)}
                      onClick={() => setSelectedId(c.id)}
                      onKeyDown={(e) => {
                        if (
                          e.target === e.currentTarget &&
                          (e.key === 'Enter' || e.key === ' ')
                        ) {
                          e.preventDefault()
                          setSelectedId(c.id)
                        }
                      }}
                    >
                      <div className={styles.changeCell} role="cell">
                        <span
                          className={styles.changeName}
                          title={changeLabel(c)}
                        >
                          {c.side === 'conflict' && (
                            <span className={styles.conflictMark}>
                              conflict
                            </span>
                          )}
                          <span>{changeLabel(c)}</span>
                        </span>
                        <span className={styles.kindTag}>{kindTag(c)}</span>
                      </div>
                      <Value change={c} side="base" />
                      <Value
                        change={c}
                        side="theirs"
                        tinted={
                          c.side === 'theirs' ||
                          c.side === 'conflict' ||
                          c.side === 'same'
                        }
                      />
                      <Value
                        change={c}
                        side="mine"
                        tinted={
                          c.side === 'mine' ||
                          c.side === 'conflict' ||
                          c.side === 'same'
                        }
                      />
                      <PickControl change={c} />
                    </div>
                  ))}
                  {visible.length === 0 && (
                    <div className={styles.empty}>
                      No changes match this filter.
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>
          </div>
        )}
        {plan.changes.length > 0 && selected && (
          <DetailPane change={selected} session={session} />
        )}

        <footer className={styles.foot}>
          <span className={styles.counts}>
            <b>{plural(plan.changes.length, 'change', 'changes')}</b> ·{' '}
            {plan.autoMerged} auto-merged ·{' '}
            {plural(plan.conflicts, 'conflict', 'conflicts')} ·{' '}
            <span className={unresolved > 0 ? styles.warn : undefined}>
              {unresolved} unresolved
            </span>
          </span>
          <Button
            variant="ghost"
            data-testid="MergeDialog-Cancel"
            disabled={!!applying}
            onClick={closeMerge}
          >
            Cancel
          </Button>
          <Button
            data-testid="MergeDialog-Download"
            disabled={blocked}
            onClick={downloadMergedJson}
          >
            Download merged JSON
          </Button>
          <Button
            data-testid="MergeDialog-ApplyOnly"
            disabled={blocked}
            onClick={() => void applyMergeSession({save: false})}
          >
            Apply to browser state
          </Button>
          <Button
            variant="primary"
            data-testid="MergeDialog-ApplySave"
            disabled={blocked}
            onClick={() => void applyMergeSession({save: true})}
          >
            {applying === 'save' ? 'Saving…' : 'Apply & save to project'}
          </Button>
        </footer>
      </div>
    </Dialog>
  )
}

function MergeLoading() {
  return (
    <Dialog
      open
      bare
      onOpenChange={(open) => !open && closeMerge()}
      width={260}
      aria-labelledby="MergeDialog-Loading"
      data-testid="MergeDialog"
    >
      <div className={styles.loading} role="status">
        <span id="MergeDialog-Loading">
          <i className={styles.spinner} aria-hidden />
          Loading version…
        </span>
      </div>
    </Dialog>
  )
}

export default function MergeDialog() {
  const session = useVal(mergeSession.pointer)
  if (!session) return null
  if (session.type === 'loading') return <MergeLoading />
  return <MergeReady session={session} />
}
