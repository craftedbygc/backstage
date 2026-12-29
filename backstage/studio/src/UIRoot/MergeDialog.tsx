import {sheetDisplayName} from '@unseenco/backstage-shared/utils/sharedObjects'
import {useVal} from '@unseenco/backstage/react'
import React, {useMemo, useState} from 'react'
import styles from './MergeDialog.module.css'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import {
  FieldCompare,
  KeyframeCompare,
  ChangeTree,
  Swatch,
  on,
  useCollapsedGroups,
  useResizableColumn,
} from './changeCompare'
import {
  buildChangeTreeFrom,
  initiallyCollapsed,
  objectSteps,
} from '@unseenco/backstage/studio/remoteVersions/changeTree'
import type {ChangeTreeStep} from '@unseenco/backstage/studio/remoteVersions/changeTree'
import type {CompareSide} from './changeCompare'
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
  unresolvedCount,
} from '@unseenco/backstage/studio/remoteVersions/merge/diff3'
import {
  clipData,
  clipName,
  colourToHex,
  compareFields,
  compareKeyframes,
  formatTime,
  keyframesOf,
  summarizeSide,
  trackKeyframes,
  clipKindLabel,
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
import {remoteVersionsConfig} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import type {VersionPlace} from '@unseenco/backstage/studio/remoteVersions/types'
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

const propLabel = (c: MergeChange) => (c.path.prop ?? []).join('.')

function changeLabel(c: MergeChange): string {
  const parts: string[] = []
  if (c.path.objectKey) parts.push(c.path.objectKey)
  const prop = propLabel(c)
  if (prop) parts.push(prop)
  else if (c.kind === 'gsapClip') {
    // A clip Studio made isn't linked to a prop.
    const name = clipName(c)
    if (name) parts.push(name)
  }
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
      return clipKindLabel(c)
    case 'sequenceLength':
      return 'sequence length'
    case 'object':
      return c.op === 'add'
        ? 'object added'
        : c.op === 'remove'
          ? 'object removed'
          : 'object'
    case 'created':
      return c.op === 'add'
        ? 'object created'
        : c.op === 'remove'
          ? 'object deleted'
          : 'created object'
    case 'other':
      return `other: ${c.path.field ?? ''}`
    default:
      return 'static value'
  }
}

/** The groups a change is in, shallow to deep: sheet, folders, object, prop. */
function changeSteps(c: MergeChange): ChangeTreeStep[] {
  const {sheetId, objectKey} = c.path
  const steps: ChangeTreeStep[] = [
    {
      key: JSON.stringify([sheetId]),
      label: sheetDisplayName(sheetId),
      level: 'sheet',
    },
    ...objectSteps([sheetId], objectKey),
  ]
  const prop = propLabel(c)
  if (prop)
    steps.push({
      key: JSON.stringify([sheetId, objectKey ?? 0, prop]),
      label: prop,
      level: 'prop',
    })
  return steps
}

/** Filter keys of a change: see `changeSteps`. */
const chainKeys = (c: MergeChange) => changeSteps(c).map((s) => s.key)

const buildTree = (changes: MergeChange[]) =>
  buildChangeTreeFrom(changes, changeSteps, (c) => c.pick === null)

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

/** Whether a version was saved by someone else, on a versions server. */
const isShared = (place: VersionPlace) =>
  place === 'remote' && !remoteVersionsConfig.get()?.provider.inBrowser

/**
 * What the version's own side is called: one kept on this computer or in this
 * browser isn't remote, and "Local" already means the working state.
 */
const versionSide = (place: VersionPlace) =>
  isShared(place) ? 'Remote' : 'Version'

const compareSides = (place: VersionPlace): CompareSide[] => [
  {side: 'base', title: 'Published', className: styles.sidePublished},
  {side: 'theirs', title: versionSide(place), className: styles.sideRemote},
  {side: 'mine', title: 'Local', className: styles.sideLocal},
]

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

function DetailPane({change, session}: {change: MergeChange; session: Ready}) {
  const sides = compareSides(session.version.place)
  const clip = change.kind === 'gsapClip'
  const values = {
    base: clip ? clipData(change.base) : change.base,
    theirs: clip ? clipData(change.theirs) : change.theirs,
    mine: clip ? clipData(change.mine) : change.mine,
  }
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
          <KeyframeCompare rows={keyframeRows} sides={sides} focus={focus} />
        ) : (
          <FieldCompare rows={compareFields(values)} sides={sides} />
        )}
      </section>
    </ScrollArea>
  )
}

const pickOptions = (
  place: VersionPlace,
): Array<SegmentedOption<MergePick>> => [
  {
    value: 'theirs',
    label: versionSide(place),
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
function PickControl({
  change,
  place,
}: {
  change: MergeChange
  place: VersionPlace
}) {
  return (
    // Picking a side doesn't open the row's detail.
    <div role="cell" onClick={(e) => e.stopPropagation()}>
      <SegmentedControl
        allowEmpty
        size="row"
        value={change.pick}
        onChange={(pick: MergePick) => setMergePick(change.id, pick)}
        options={pickOptions(place)}
        aria-label="Use value from"
        className={cx(styles.pick, change.pick === null && styles.need)}
      />
    </div>
  )
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

// ---------------------------------------------------------------------------
// Dialog

function MergeReady({session}: {session: Ready}) {
  const {plan, version, mine, applying} = session
  const [tab, setTab] = useState<Tab>('all')
  const [sideWidth, startResize] = useResizableColumn(
    SIDE_DEFAULT,
    SIDE_MIN,
    SIDE_MAX,
  )
  const [filter, setFilter] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const unresolved = unresolvedCount(plan)
  const tree = useMemo(() => buildTree(plan.changes), [plan.changes])
  const [collapsed, toggle] = useCollapsedGroups(() =>
    initiallyCollapsed(buildTree(plan.changes)),
  )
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
    ...(version.place === 'remote' ? [version.author.name, host] : []),
    relativeTime(version.createdAt),
    basedText,
  ].filter(Boolean)

  const blocked = unresolved > 0 || !!applying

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
      height="calc(100vh / var(--studio-scale, 1) - 48px)"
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
            <span className={cx(styles.chip, styles.sideRemote)}>
              {versionSide(version.place)}
            </span>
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
              <ChangeTree
                tree={tree}
                total={plan.changes.length}
                filter={filter}
                onFilter={setFilter}
                collapsed={collapsed}
                onToggle={toggle}
                flagLabel="Has unresolved conflicts"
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
                  {isShared(version.place) ? 'Accept theirs' : 'Accept version'}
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
                    <span role="columnheader">
                      {versionSide(version.place)}
                    </span>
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
                      <PickControl change={c} place={version.place} />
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
