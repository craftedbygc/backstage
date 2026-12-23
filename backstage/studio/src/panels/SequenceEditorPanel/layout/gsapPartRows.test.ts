/*
 * @jest-environment jsdom
 */
import {prism, val} from '@unseenco/backstage/dataverse'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type {GsapClipTrack} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {
  clearAnimationRegistryForTests,
  registerAnimationInRegistry,
} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {setCollapsedSheetItems} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/setCollapsedSheetObjectOrCompoundProp'
import {collectCollapsibles} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Left/collectCollapsibles'
import {gsap} from 'gsap'
import type {SequenceEditorTree_AllRowTypes} from './tree'
import {calculateSequenceEditorTree} from './tree'

// Backstage Lite has no sequence editor.
const isLite = process.env.BACKSTAGE_LITE_TEST === '1'
const describeFull = isLite ? describe.skip : describe
const testFull = isLite ? test.skip : test

afterEach(clearAnimationRegistryForTests)

const ROW_HEIGHT = 26

async function setup(
  animation: unknown,
  clip: Partial<GsapClipTrack> = {},
  {isRegistered = true} = {},
) {
  const {studio, sheet, project} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const sheetObject = privateAPI(project.sheet('Sheet').object('GSAP / T', {}))
  if (isRegistered) {
    registerAnimationInRegistry({
      id: 'GSAP / T',
      label: 'T',
      animation: animation as $IntentionalAny,
      sheetObject,
    })
  }
  studio.transaction(({stateEditors}) => {
    stateEditors.coreByProject.historic.sheetsById.sequence.addGsapClipTrack({
      ...sheetObject.address,
      gsapAnimationId: 'GSAP / T',
      start: 0,
      duration: 2,
      ...clip,
    })
  })
  const treeD = prism(() => calculateSequenceEditorTree(sheet, studio))
  const read = () => {
    const tree = val(treeD)
    const rows: SequenceEditorTree_AllRowTypes[] = []
    const visit = (row: SequenceEditorTree_AllRowTypes) => {
      if (row.shouldRender) rows.push(row)
      if ('children' in row) row.children.forEach(visit)
    }
    visit(tree)
    return {
      tree,
      rows,
      labels: rows.map((r) => ('displayLabel' in r ? r.displayLabel : r.type)),
    }
  }
  const fold = (isCollapsed: boolean) =>
    setCollapsedSheetItems(isCollapsed, collectCollapsibles(read().tree))
  return {read, fold}
}

const targets = (n: number) => Array.from({length: n}, () => ({x: 0}))
const stagger = (n: number) =>
  gsap.to(targets(n), {x: 1, duration: 1, stagger: 0.1, paused: true})

/** Rows have no gaps or overlaps, whatever is folded. */
function expectRowsToStack(rows: SequenceEditorTree_AllRowTypes[]) {
  rows.forEach((row, i) => {
    expect(row.nodeHeight).toBe(ROW_HEIGHT)
    if (i > 0) expect(row.top).toBe(rows[i - 1].top + ROW_HEIGHT)
  })
}

describeFull('rows for the inner timing of a tween', () => {
  test('are folded at first, and then shown with their bars', async () => {
    const {read, fold} = await setup(stagger(3))
    const folded = read()
    expect(folded.rows.filter((r) => r.type === 'gsapPart')).toEqual([])
    expect(folded.rows[folded.rows.length - 1]).toMatchObject({
      type: 'sheetObject',
      gsapClip: {hasParts: true, isCollapsed: true},
    })

    fold(false)
    const {tree, rows, labels} = read()
    const parts = rows.filter((r) => r.type === 'gsapPart')
    expect(parts).toHaveLength(3)
    expect(parts[0]).toMatchObject({bars: [{start: 0}]})
    expectRowsToStack(rows)
    expect(tree.heightIncludingChildren).toBe(rows.length * ROW_HEIGHT)

    fold(true)
    fold(false)
    expect(read().labels).toEqual(labels)
  })

  test('stop at 20, with one row for the rest', async () => {
    const {read, fold} = await setup(stagger(23))
    fold(false)
    const parts = read().rows.filter((r) => r.type === 'gsapPart')
    expect(parts).toHaveLength(21)
    expect(parts[20]).toMatchObject({displayLabel: '+3 more', bars: []})
    expect(new Set(parts.map((p) => p.sheetItemKey)).size).toBe(21)
  })

  test('there are none for an animation that is not registered', async () => {
    const {read, fold} = await setup(stagger(3), {}, {isRegistered: false})
    fold(false)
    const {rows} = read()
    expect(rows.filter((r) => r.type === 'gsapPart')).toEqual([])
    expect(rows[rows.length - 1]).toMatchObject({gsapClip: {hasParts: false}})
  })
})

testFull(
  'a tween in a timeline has them too, its siblings stay as they were',
  async () => {
    const timeline = gsap
      .timeline({paused: true})
      .to(targets(2), {x: 1, duration: 1, stagger: 1, id: 'Many'}, 0)
      .to({x: 0}, {x: 1, duration: 1, id: 'One'}, 1)
    const {read, fold} = await setup(timeline, {
      timelineSpan: 2,
      timelineChildren: [
        {childId: 'child_0', label: 'Many', localStart: 0, localDuration: 2},
        {childId: 'child_1', label: 'One', localStart: 1, localDuration: 1},
      ],
    })
    // The children of a timeline show by default, their own rows don't.
    expect(read().labels.slice(-2)).toEqual(['Many', 'One'])

    fold(false)
    const {rows, labels} = read()
    expect(rows.slice(-4).map((r) => r.type)).toEqual([
      'gsapChildClip',
      'gsapPart',
      'gsapPart',
      'gsapChildClip',
    ])
    expect(labels[labels.length - 1]).toBe('One')
    expectRowsToStack(rows)
    expect(rows[rows.length - 2]).toMatchObject({
      bars: [{start: 1, duration: 1}],
    })

    fold(true)
    expect(read().rows.filter((r) => r.type !== 'sheetObject')).toHaveLength(1)
  },
)
