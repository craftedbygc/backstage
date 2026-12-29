/*
 * @jest-environment jsdom
 */
import '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {val} from '@unseenco/backstage/dataverse'
import type {UIPanelId} from '@unseenco/backstage-shared/utils/ids'
import {panelDimsToPanelPosition} from './BasePanel'
import type {PanelStuff} from './BasePanel'
import {panelPositionToEdges} from './common'
import {
  closePanel,
  combinePanes,
  floatMergedTab,
  floatingPanelsD,
  isPanelShown,
  mergePaneInto,
  moveMergedTab,
  openMergedPanesD,
  ownFloatingPlace,
  panelTitle,
  showMergedTab,
  splitMergedPane,
} from './mergedPanes'
import {detailPanelId, outlinePanelId} from './mergedPanesState'
import type {PaneBarEntry} from './paneDrop'

const note = 'pane-notes #1' as UIPanelId
const map = 'pane-map #1' as UIPanelId

/** A floating pane as its card on screen describes itself. */
const panel = (panelId: UIPanelId, left = 100): PanelStuff => {
  const dims = {left, top: 60, width: 320, height: 300}
  return {
    panelId,
    positionId: panelId,
    isFloating: true,
    dims,
    storedDims: dims,
    storedWidth: dims.width,
    minDims: {width: 200, height: 100},
    positionUnit: 'px',
    autoHeight: false,
    maxHeight: Infinity,
    maxWidth: Infinity,
    boundsHighlighted: false,
    addBoundsHighlightLock: () => () => {},
  }
}
const bar = (panelId: UIPanelId, left?: number): PaneBarEntry => ({
  bar: document.createElement('div'),
  panel: {current: panel(panelId, left)},
})
const place = (left: number, top: number) =>
  panelDimsToPanelPosition(
    {left, top, width: 240, height: 180},
    {width: window.innerWidth, height: window.innerHeight},
    'px',
  )
const merged = () =>
  openMergedPanesD.getValue().map(({panels, shown}) => [panels, shown])
const mergedId = () => openMergedPanesD.getValue()[0].id
const setPins = (visible: boolean) =>
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setPinOutline(visible)
    stateEditors.studio.ahistoric.setPinDetails(visible)
  })

beforeAll(() => {
  void studio.initialize({usePersistentStorage: false})
  studio.extend({
    id: 'test-extension',
    panes: ['notes', 'map'].map((name) => ({
      class: name,
      title: name,
      mount: () => {},
    })),
  })
})

beforeEach(() => {
  studio.panes.list().forEach((pane) => pane.close())
  getStudio().transaction(({drafts, stateEditors}) => {
    delete drafts.ahistoric.mergedPanes
    drafts.ahistoric.floatingPanes = {}
    stateEditors.studio.ahistoric.setDockedMode(false)
  })
  setPins(true)
  studio.panes.open('notes')
  studio.panes.open('map')
})

it('combines every open pane, and splits them again', () => {
  expect(floatingPanelsD.getValue()).toEqual([
    outlinePanelId,
    detailPanelId,
    note,
    map,
  ])
  combinePanes(panel(note))
  expect(merged()).toEqual([[[note, outlinePanelId, detailPanelId, map], note]])
  splitMergedPane(mergedId())
  expect(merged()).toEqual([])
})

it('merges a dropped pane, and then the merged pane, with others', () => {
  mergePaneInto(note, bar(outlinePanelId))
  expect(merged()).toEqual([[[outlinePanelId, note], note]])
  mergePaneInto(mergedId(), bar(map))
  expect(merged()).toEqual([[[map, outlinePanelId, note], note]])
  expect(panelTitle(mergedId())).toBe('notes')
})

it('brings a tab to the front when its pane is opened or asked for', () => {
  combinePanes(panel(note))
  expect(isPanelShown(outlinePanelId)).toBe(false)
  setPins(true)
  expect(merged()[0][1]).toBe(detailPanelId)
  expect(isPanelShown(detailPanelId)).toBe(true)
  studio.panes.open('map')
  expect(merged()[0][1]).toBe(map)
})

it('keeps the place of a closed pane, and shows the tab next to it', () => {
  combinePanes(panel(outlinePanelId))
  showMergedTab(mergedId(), detailPanelId)
  closePanel(detailPanelId)
  expect(merged()).toEqual([[[outlinePanelId, note, map], note]])
  setPins(true)
  expect(merged()).toEqual([
    [[outlinePanelId, detailPanelId, note, map], detailPanelId],
  ])
})

it('is one pane again once the others are closed', () => {
  mergePaneInto(note, bar(map))
  studio.panes.close('notes')
  expect(merged()).toEqual([])
  expect(floatingPanelsD.getValue()).toContain(map)
})

it('moves a tab that floats again off the merged pane', () => {
  mergePaneInto(note, bar(map))
  const id = mergedId()
  floatMergedTab(panel(id), map, place(110, 70))
  expect(merged()).toEqual([])
  const position = val(getStudio().atomP.historic.panelPositions[map])!
  const {left, top} = panelPositionToEdges(position, {
    width: window.innerWidth,
    height: window.innerHeight,
  })
  expect([left, top]).toEqual([128, 88])
})

it('floats a tab where it was dropped, at its own size', () => {
  mergePaneInto(note, bar(map))
  floatMergedTab(panel(mergedId()), map, place(110, 70), {left: 400, top: 200})
  expect(merged()).toEqual([])
  expect(ownFloatingPlace(map, place(0, 0)).dims).toEqual({
    left: 400,
    top: 200,
    width: 240,
    height: 180,
  })
})

it('puts tabs in another order', () => {
  combinePanes(panel(note))
  moveMergedTab(map, 'before', outlinePanelId)
  expect(merged()[0][0]).toEqual([note, map, outlinePanelId, detailPanelId])
  moveMergedTab(note, 'after', detailPanelId)
  expect(merged()[0][0]).toEqual([map, outlinePanelId, detailPanelId, note])
})

it('has only the floating extension panes in docked mode', () => {
  combinePanes(panel(note))
  getStudio().transaction(({drafts, stateEditors}) => {
    stateEditors.studio.ahistoric.setDockedMode(true)
    drafts.ahistoric.floatingPanes = {['notes #1' as any]: true}
  })
  expect(floatingPanelsD.getValue()).toEqual([note])
  expect(merged()).toEqual([])
  expect(isPanelShown(outlinePanelId)).toBe(true)
})
