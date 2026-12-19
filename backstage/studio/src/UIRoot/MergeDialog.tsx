import {useVal} from '@unseenco/backstage/react'
import React, {useEffect, useMemo, useState} from 'react'
import styled from 'styled-components'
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
import {relativeTime} from '@unseenco/backstage/studio/remoteVersions/relativeTime'
import {
  DialogBox,
  DialogOverlay,
} from '@unseenco/backstage/studio/uiComponents/StudioDialog'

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
// Styled

const Box = styled(DialogBox)`
  display: flex;
  flex-direction: column;
  max-width: 1200px;
  height: 100%;
  padding: 0;
  overflow: hidden;
`

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--studio-border);
`

const HeaderText = styled.div`
  flex: 1;
  min-width: 0;
`

const Title = styled.h2`
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
  color: var(--studio-text-root);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const Meta = styled.div`
  font-size: 12px;
  color: var(--studio-text-label);
`

const Legend = styled.div`
  display: flex;
  gap: 6px;
  align-items: center;
`

const Chip = styled.span<{$color: string}>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--studio-chip-bg);
  font-size: 11px;
  color: var(--studio-text-value);

  &::before {
    content: '';
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: ${(p) => p.$color};
  }
`

const Button = styled.button<{$primary?: boolean; $tone?: string}>`
  padding: 6px 12px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid
    ${(p) =>
      p.$tone ??
      (p.$primary
        ? 'var(--studio-legacy-accent)'
        : 'var(--studio-border-hover)')};
  background: ${(p) =>
    p.$primary ? 'var(--studio-legacy-accent)' : 'var(--studio-surface)'};
  color: ${(p) => p.$tone ?? 'var(--studio-text-focus)'};
  font: inherit;
  font-size: 12px;
  font-weight: ${(p) => (p.$primary ? 600 : 500)};
  cursor: pointer;
  appearance: none;
  white-space: nowrap;

  &:hover:not(:disabled) {
    background: ${(p) =>
      p.$primary
        ? 'var(--studio-accent-hover)'
        : 'var(--studio-surface-hover)'};
    border-color: ${(p) =>
      p.$tone ??
      (p.$primary ? 'var(--studio-accent-hover)' : 'var(--studio-focus-ring)')};
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`

const Body = styled.div`
  display: flex;
  flex: 1;
  min-height: 0;
`

const Sidebar = styled.div`
  width: 240px;
  flex-shrink: 0;
  overflow: auto;
  padding: 8px 0;
  border-right: 1px solid var(--studio-border);
`

const TreeButton = styled.button<{$depth: number; $active: boolean}>`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 3px 10px 3px ${(p) => 10 + p.$depth * 14}px;
  border: 0;
  background: ${(p) =>
    p.$active ? 'var(--studio-surface-active)' : 'transparent'};
  color: ${(p) =>
    p.$active ? 'var(--studio-text-focus)' : 'var(--studio-text-value)'};
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--studio-surface-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: -2px;
  }
`

const TreeLabel = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const Count = styled.span`
  font-size: 11px;
  color: var(--studio-text-muted);
`

const Dot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--studio-conflict);
  flex-shrink: 0;
`

const Main = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
`

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--studio-border);
`

const Spacer = styled.div`
  flex: 1;
`

const TabButton = styled.button<{$active: boolean}>`
  padding: 4px 10px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid transparent;
  background: ${(p) =>
    p.$active ? 'var(--studio-surface-active)' : 'transparent'};
  color: ${(p) =>
    p.$active ? 'var(--studio-text-focus)' : 'var(--studio-text-label)'};
  font: inherit;
  font-size: 12px;
  cursor: pointer;

  &:hover {
    background: var(--studio-surface-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: 1px;
  }
`

const TableWrap = styled.div`
  flex: 1;
  min-height: 120px;
  overflow: auto;
`

const Table = styled.div`
  min-width: 760px;
  font-size: 12px;
`

const Grid = styled.div`
  display: grid;
  /* minmax(0, …): long values ellipsize instead of widening their column.
     The pick column has a fixed width so every row (each its own grid) and
     the header line up. */
  --merge-use-column: 176px;
  grid-template-columns:
    minmax(0, 2fr) minmax(0, 1.2fr) minmax(0, 1.2fr) minmax(0, 1.2fr)
    var(--merge-use-column);
  align-items: center;
  gap: 8px;
`

const HeadRow = styled(Grid)`
  text-align: left;

  /* Line up with the value cells' inner padding. */
  & > span:not(:first-child):not(:last-child) {
    padding-left: 6px;
  }

  position: sticky;
  top: 0;
  z-index: 1;
  padding: 6px 12px;
  background: var(--studio-panel-bg, #282b2f);
  border-bottom: 1px solid var(--studio-border);
  font-size: 11px;
  color: var(--studio-text-muted);
`

const Row = styled(Grid)<{$selected: boolean; $unresolved: boolean}>`
  padding: 6px 12px;
  border-bottom: 1px solid var(--studio-border);
  background: ${(p) =>
    p.$unresolved
      ? 'var(--studio-conflict-tint)'
      : p.$selected
      ? 'var(--studio-surface-hover)'
      : 'transparent'};
  box-shadow: ${(p) =>
    p.$selected ? 'inset 2px 0 0 var(--studio-focus-ring)' : 'none'};
  cursor: pointer;

  &:hover {
    background: ${(p) =>
      p.$unresolved
        ? 'var(--studio-conflict-tint)'
        : 'var(--studio-surface-hover)'};
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: -2px;
  }
`

const ChangeCell = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--studio-text-value);
`

const ChangeName = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;

  & > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const KindTag = styled.span`
  font-size: 11px;
  color: var(--studio-text-muted);
`

const ConflictMark = styled.span`
  flex-shrink: 0;
  padding: 0 5px;
  border-radius: 3px;
  background: var(--studio-conflict-tint);
  border: 1px solid var(--studio-conflict);
  color: var(--studio-conflict);
  font-size: 10px;
  line-height: 14px;
`

const ValueCell = styled.div<{$tint?: string}>`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 2px 6px;
  border-radius: var(--studio-radius-sm);
  font-family: var(--studio-font-mono);
  font-size: 11px;
  color: var(--studio-text-value);
  background: ${(p) =>
    p.$tint
      ? `color-mix(in srgb, ${p.$tint} 16%, transparent)`
      : 'transparent'};

  & > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const Swatch = styled.span<{$color: string}>`
  display: inline-block;
  width: 12px;
  height: 12px;
  flex-shrink: 0;
  border-radius: 3px;
  border: 1px solid var(--studio-border-hover);
  background: ${(p) => p.$color};
`

const Segmented = styled.div`
  display: inline-flex;
  border: 1px solid var(--studio-border-hover);
  border-radius: var(--studio-legacy-radius);
  overflow: hidden;
`

const Segment = styled.button<{$on: boolean; $color: string}>`
  padding: 3px 8px;
  border: 0;
  border-right: 1px solid var(--studio-border-hover);
  background: ${(p) =>
    p.$on ? `color-mix(in srgb, ${p.$color} 28%, transparent)` : 'transparent'};
  color: ${(p) =>
    p.$on ? 'var(--studio-text-focus)' : 'var(--studio-text-label)'};
  font: inherit;
  font-size: 11px;
  cursor: pointer;

  &:last-child {
    border-right: 0;
  }

  &:hover {
    background: var(--studio-surface-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: -2px;
  }
`

const Detail = styled.div`
  flex-shrink: 0;
  max-height: 36%;
  overflow: auto;
  padding: 10px 12px;
  border-top: 1px solid var(--studio-border);
  background: var(--studio-surface-subtle);
`

const DetailTitle = styled.div`
  margin-bottom: 8px;
  font-weight: 600;
  color: var(--studio-text-root);
`

const CompareGrid = styled.div`
  display: flex;
  flex-direction: column;
  font-size: 11px;
`

const CompareHead = styled.div`
  display: grid;
  text-align: left;
  grid-template-columns: minmax(0, 1fr) repeat(3, minmax(0, 1.4fr));
  gap: 6px;
  padding: 0 0 4px;
  color: var(--studio-text-muted);
`

const SideHead = styled.span<{$color: string}>`
  display: flex;
  align-items: center;
  gap: 5px;

  &::before {
    content: '';
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: ${(p) => p.$color};
  }
`

const CompareRow = styled(CompareHead)<{$dim: boolean}>`
  padding: 2px 0;
  border-top: 1px solid var(--studio-border);
  color: var(--studio-text-value);
  opacity: ${(p) => (p.$dim ? 0.55 : 1)};
`

const FieldName = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--studio-font-mono);
  color: var(--studio-text-label);
  align-self: center;
`

const CompareTint = styled.div<{$tint?: string}>`
  min-width: 0;
  border-radius: var(--studio-radius-sm);
  background: ${(p) =>
    p.$tint
      ? `color-mix(in srgb, ${p.$tint} 16%, transparent)`
      : 'transparent'};
`

const CompareCell = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 2px 6px;
  font-family: var(--studio-font-mono);

  & > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const LinkButton = styled.button`
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--studio-text-label);
  font: inherit;
  font-size: 11px;
  text-decoration: underline;
  cursor: pointer;
`

const Lanes = styled.div`
  display: grid;
  grid-template-columns: 80px 1fr;
  align-items: center;
  gap: 4px 10px;
  margin-bottom: 10px;
  font-size: 11px;
`

const LaneLabel = styled.span<{$color: string}>`
  color: ${(p) => p.$color};
`

const Lane = styled.div`
  position: relative;
  height: 16px;
  margin: 0 8px;
  border-radius: 2px;
  background: linear-gradient(var(--studio-border), var(--studio-border)) center /
    100% 1px no-repeat;
`

const Diamond = styled.span<{$color: string; $differs: boolean}>`
  position: absolute;
  top: 50%;
  width: 3px;
  height: 3px;
  background: ${(p) => p.$color};
  opacity: ${(p) => (p.$differs ? 1 : 0.45)};
  outline: ${(p) =>
    p.$differs ? '1px solid var(--studio-text-focus)' : 'none'};
  outline-offset: 1px;
  transform: translate(-50%, -50%) rotate(45deg);
`

const Axis = styled.div`
  display: flex;
  justify-content: space-between;
  margin: 0 8px;
  color: var(--studio-text-muted);
  font-family: var(--studio-font-mono);
`

const Footer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--studio-border);
`

const Counts = styled.div`
  flex: 1;
  font-size: 12px;
  color: var(--studio-text-label);
`

const Empty = styled.div`
  padding: 32px 16px;
  text-align: center;
  color: var(--studio-text-label);
`

const LoadingBox = styled(DialogBox)`
  max-width: 260px;
  text-align: center;
  font-size: 12px;
  color: var(--studio-text-label);
`

// ---------------------------------------------------------------------------
// Pieces

const SIDE_COLOR: Record<Side, string> = {
  base: 'var(--studio-version-base)',
  theirs: 'var(--studio-version-theirs)',
  mine: 'var(--studio-version-mine)',
}

function useEscape(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeMerge()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [enabled])
}

function Value({
  change,
  side,
  tint,
}: {
  change: MergeChange
  side: Side
  tint?: string
}) {
  const text = summarizeSide(change, side)
  const swatch = sideColour(change, side)
  return (
    <ValueCell $tint={tint} title={text}>
      {swatch && <Swatch $color={swatch} />}
      <span>{text}</span>
    </ValueCell>
  )
}

const SIDES: Array<[Side, string]> = [
  ['base', 'Published'],
  ['theirs', 'Remote'],
  ['mine', 'Local'],
]

function CompareValue({value}: {value: unknown}) {
  const text = formatValue(value)
  return (
    <CompareCell title={text}>
      {isColourValue(value) && <Swatch $color={colourToHex(value)} />}
      <span>{text}</span>
    </CompareCell>
  )
}

/** Field by field: what differs is lined up, the rest folds away. */
function FieldCompare({rows}: {rows: FieldRow[]}) {
  const [showSame, setShowSame] = useState(false)
  const differing = rows.filter((r) => r.differs)
  const same = rows.filter((r) => !r.differs)
  const shown = showSame ? rows : differing
  return (
    <>
      <CompareGrid role="table" aria-label="Fields">
        <CompareHead role="row">
          <span role="columnheader">Field</span>
          {SIDES.map(([side, title]) => (
            <SideHead key={side} role="columnheader" $color={SIDE_COLOR[side]}>
              {title}
            </SideHead>
          ))}
        </CompareHead>
        {shown.map((r) => (
          <CompareRow key={r.path} role="row" $dim={!r.differs}>
            <FieldName role="cell" title={r.path}>
              {r.path}
            </FieldName>
            {SIDES.map(([side]) => (
              <CompareTint
                key={side}
                role="cell"
                $tint={
                  side !== 'base' && !jsonEqual(r[side], r.base)
                    ? SIDE_COLOR[side]
                    : undefined
                }
              >
                <CompareValue value={r[side]} />
              </CompareTint>
            ))}
          </CompareRow>
        ))}
      </CompareGrid>
      {same.length > 0 && (
        <LinkButton type="button" onClick={() => setShowSame((v) => !v)}>
          {showSame
            ? 'Hide unchanged fields'
            : `Show ${same.length} unchanged ${
                same.length === 1 ? 'field' : 'fields'
              }`}
        </LinkButton>
      )}
    </>
  )
}

/**
 * Keyframes on a shared timeline, one lane per side, then a table lined up by
 * time. Differences are marked on the lane and tinted in the table.
 */
function KeyframeCompare({
  rows,
  focus,
}: {
  rows: KeyframeRow[]
  /** A keyframe change: its time, shown against the rest of the track. */
  focus?: number
}) {
  const isFocus = (r: KeyframeRow) =>
    focus === undefined || formatTime(r.position) === formatTime(focus)
  const end = Math.max(1e-6, ...rows.map((r) => r.position))
  const pct = (t: number) => `${(t / end) * 100}%`
  const cellNote = (r: KeyframeRow, side: Side) => {
    const k = r[side]
    if (!k) return undefined
    const base = r.base
    if (side === 'base' || !base) return undefined
    if (
      jsonEqual(k.value, base.value) &&
      !jsonEqual(keyframeShape(k), keyframeShape(base))
    )
      return 'easing'
    return undefined
  }
  return (
    <>
      <Lanes aria-hidden>
        {SIDES.map(([side, title]) => (
          <React.Fragment key={side}>
            <LaneLabel $color={SIDE_COLOR[side]}>{title}</LaneLabel>
            <Lane>
              {rows.map((r) =>
                r[side] ? (
                  <Diamond
                    key={r.position}
                    style={{left: pct(r.position)}}
                    $color={SIDE_COLOR[side]}
                    $differs={r.differs && isFocus(r)}
                    title={`${formatTime(r.position)} · ${formatValue(
                      r[side]!.value,
                    )}`}
                  />
                ) : null,
              )}
            </Lane>
          </React.Fragment>
        ))}
        <span />
        <Axis>
          <span>0s</span>
          <span>{formatTime(end)}</span>
        </Axis>
      </Lanes>
      <CompareGrid role="table" aria-label="Keyframes">
        <CompareHead role="row">
          <span role="columnheader">Time</span>
          {SIDES.map(([side, title]) => (
            <SideHead key={side} role="columnheader" $color={SIDE_COLOR[side]}>
              {title}
            </SideHead>
          ))}
        </CompareHead>
        {rows.map((r) => (
          <CompareRow
            key={r.position}
            role="row"
            $dim={!r.differs || !isFocus(r)}
          >
            <FieldName role="cell">{formatTime(r.position)}</FieldName>
            {SIDES.map(([side]) => {
              const k = r[side]
              const note = cellNote(r, side)
              const changed =
                side !== 'base' && !jsonEqual(k ?? null, r.base ?? null)
              return (
                <CompareTint
                  key={side}
                  role="cell"
                  $tint={changed ? SIDE_COLOR[side] : undefined}
                >
                  {k ? (
                    <CompareCell title={formatValue(k.value)}>
                      {isColourValue(k.value) && (
                        <Swatch $color={colourToHex(k.value)} />
                      )}
                      <span>
                        {formatValue(k.value)}
                        {note ? ` · ${note}` : ''}
                      </span>
                    </CompareCell>
                  ) : (
                    <CompareCell>
                      <span>{changed ? 'removed' : '—'}</span>
                    </CompareCell>
                  )}
                </CompareTint>
              )
            })}
          </CompareRow>
        ))}
      </CompareGrid>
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
    <Detail data-testid="MergeDialog-Detail">
      <DetailTitle>
        {changeLabel(change)} <KindTag>{kindTag(change)}</KindTag>
      </DetailTitle>
      {keyframeRows ? (
        <KeyframeCompare rows={keyframeRows} focus={focus} />
      ) : (
        <FieldCompare rows={compareFields(values)} />
      )}
    </Detail>
  )
}

function PickControl({change}: {change: MergeChange}) {
  const options: Array<[MergePick, string, string]> = [
    ['theirs', 'Remote', 'Use remote'],
    ['mine', 'Local', 'Use local'],
    ['base', 'Published', 'Use published'],
  ]
  return (
    <Segmented role="group" aria-label="Use value from">
      {options.map(([pick, text, label]) => (
        <Segment
          key={pick}
          type="button"
          aria-label={label}
          aria-pressed={change.pick === pick}
          $on={change.pick === pick}
          $color={SIDE_COLOR[pick]}
          onClick={(e) => {
            e.stopPropagation()
            setMergePick(change.id, pick)
          }}
        >
          {text}
        </Segment>
      ))}
    </Segmented>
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
            type="button"
            $depth={depth}
            $active={filter === n.key}
            aria-pressed={filter === n.key}
            onClick={() => onSelect(filter === n.key ? null : n.key)}
          >
            <TreeLabel title={n.label}>{n.label}</TreeLabel>
            {n.unresolved && <Dot aria-label="Has unresolved conflicts" />}
            <Count>{n.count}</Count>
          </TreeButton>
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

// ---------------------------------------------------------------------------
// Dialog

function MergeReady({session}: {session: Ready}) {
  useEscape(!session.applying)
  const {plan, version, mine, applying} = session
  const [tab, setTab] = useState<Tab>('all')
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
    <DialogOverlay>
      <Box
        role="dialog"
        aria-modal="true"
        aria-labelledby="MergeDialog-Title"
        data-testid="MergeDialog"
      >
        <Header>
          <HeaderText>
            <Title id="MergeDialog-Title">Merge {version.label}</Title>
            <Meta>{meta.join(' · ')}</Meta>
          </HeaderText>
          <Legend aria-label="Legend">
            <Chip $color={SIDE_COLOR.theirs}>Remote</Chip>
            <Chip $color={SIDE_COLOR.mine}>Local</Chip>
            <Chip $color={SIDE_COLOR.base}>Published</Chip>
          </Legend>
          <Button
            type="button"
            aria-label="Close"
            disabled={!!applying}
            onClick={closeMerge}
          >
            ✕
          </Button>
        </Header>

        {plan.changes.length === 0 ? (
          <Empty>
            Nothing to merge: this version matches your local state.
          </Empty>
        ) : (
          <Body>
            <Sidebar aria-label="Changed objects">
              <TreeButton
                type="button"
                $depth={0}
                $active={filter === null}
                aria-pressed={filter === null}
                onClick={() => setFilter(null)}
              >
                <TreeLabel>All</TreeLabel>
                <Count>{plan.changes.length}</Count>
              </TreeButton>
              <TreeItems
                nodes={tree}
                depth={0}
                filter={filter}
                onSelect={setFilter}
              />
            </Sidebar>
            <Main>
              <Toolbar>
                {(
                  [
                    ['all', 'All', plan.changes.length],
                    ['conflicts', 'Conflicts', conflictCount],
                    ['unresolved', 'Unresolved', unresolved],
                  ] as const
                ).map(([id, text, n]) => (
                  <TabButton
                    key={id}
                    type="button"
                    $active={tab === id}
                    aria-pressed={tab === id}
                    onClick={() => setTab(id)}
                  >
                    {text} ({n})
                  </TabButton>
                ))}
                <Spacer />
                <Button
                  type="button"
                  $tone={SIDE_COLOR.theirs}
                  disabled={!!applying || bulkState.allTheirs}
                  onClick={() => pickAllChanges('theirs')}
                >
                  Accept theirs
                </Button>
                <Button
                  type="button"
                  $tone={SIDE_COLOR.mine}
                  disabled={!!applying || bulkState.allMine}
                  onClick={() => pickAllChanges('mine')}
                >
                  Accept mine
                </Button>
                <Button
                  type="button"
                  disabled={!!applying || bulkState.auto}
                  onClick={restoreAutoMerge}
                >
                  Restore auto-merge
                </Button>
              </Toolbar>
              <TableWrap>
                <Table role="table" aria-label="Changes">
                  <HeadRow role="row">
                    <span role="columnheader">Change</span>
                    <span role="columnheader">Published</span>
                    <span role="columnheader">Remote</span>
                    <span role="columnheader">Local</span>
                    <span role="columnheader">Use</span>
                  </HeadRow>
                  {visible.map((c) => (
                    <Row
                      key={c.id}
                      role="row"
                      tabIndex={0}
                      aria-selected={selectedId === c.id}
                      data-testid="MergeDialog-Row"
                      data-change-id={c.id}
                      $selected={selectedId === c.id}
                      $unresolved={c.pick === null}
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
                      <ChangeCell role="cell">
                        <ChangeName title={changeLabel(c)}>
                          {c.side === 'conflict' && (
                            <ConflictMark>conflict</ConflictMark>
                          )}
                          <span>{changeLabel(c)}</span>
                        </ChangeName>
                        <KindTag>{kindTag(c)}</KindTag>
                      </ChangeCell>
                      <div role="cell">
                        <Value change={c} side="base" />
                      </div>
                      <div role="cell">
                        <Value
                          change={c}
                          side="theirs"
                          tint={
                            c.side === 'theirs' ||
                            c.side === 'conflict' ||
                            c.side === 'same'
                              ? SIDE_COLOR.theirs
                              : undefined
                          }
                        />
                      </div>
                      <div role="cell">
                        <Value
                          change={c}
                          side="mine"
                          tint={
                            c.side === 'mine' ||
                            c.side === 'conflict' ||
                            c.side === 'same'
                              ? SIDE_COLOR.mine
                              : undefined
                          }
                        />
                      </div>
                      <div role="cell">
                        <PickControl change={c} />
                      </div>
                    </Row>
                  ))}
                  {visible.length === 0 && (
                    <Empty>No changes match this filter.</Empty>
                  )}
                </Table>
              </TableWrap>
              {selected && <DetailPane change={selected} session={session} />}
            </Main>
          </Body>
        )}

        <Footer>
          <Counts>
            {plan.changes.length}{' '}
            {plan.changes.length === 1 ? 'change' : 'changes'} ·{' '}
            {plan.autoMerged} auto-merged · {plan.conflicts}{' '}
            {plan.conflicts === 1 ? 'conflict' : 'conflicts'} · {unresolved}{' '}
            unresolved
          </Counts>
          <Button
            type="button"
            data-testid="MergeDialog-Cancel"
            disabled={!!applying}
            onClick={closeMerge}
          >
            Cancel
          </Button>
          <Button
            type="button"
            data-testid="MergeDialog-Download"
            disabled={blocked}
            onClick={downloadMergedJson}
          >
            Download merged JSON
          </Button>
          <Button
            type="button"
            data-testid="MergeDialog-ApplyOnly"
            disabled={blocked}
            onClick={() => void applyMergeSession({save: false})}
          >
            Apply to browser state
          </Button>
          <Button
            $primary
            type="button"
            data-testid="MergeDialog-ApplySave"
            disabled={blocked}
            onClick={() => void applyMergeSession({save: true})}
          >
            {applying === 'save' ? 'Saving…' : 'Apply & save to project'}
          </Button>
        </Footer>
      </Box>
    </DialogOverlay>
  )
}

function MergeLoading() {
  useEscape(true)
  return (
    <DialogOverlay>
      <LoadingBox
        role="dialog"
        aria-modal="true"
        aria-label="Loading version"
        data-testid="MergeDialog"
      >
        Loading version…
      </LoadingBox>
    </DialogOverlay>
  )
}

export default function MergeDialog() {
  const session = useVal(mergeSession.pointer)
  if (!session) return null
  if (session.type === 'loading') return <MergeLoading />
  return <MergeReady session={session} />
}
