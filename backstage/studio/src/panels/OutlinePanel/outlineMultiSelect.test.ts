/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type {ISheet} from '@unseenco/backstage'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {
  getStudioActiveSequenceVariant,
  setStudioActiveSequenceVariant,
} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {
  toggleVersionsPanel,
  versionsPanelOpen,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {isObjectOverriddenInVariant} from '@unseenco/backstage/studio/utils/variantObjectOverrides'
import {selectionMenuItemsD} from './objectMenuItems'
import {
  clickObjectRow,
  registerObjectRow,
  selectRowForMenu,
  toggleObjectRows,
} from './outlineMultiSelect'
import type {ObjectRow} from './outlineMultiSelect'

const DEFAULT = 'default' as SequenceVariantId
const MOBILE = 'mobile' as SequenceVariantId

describe('selecting several objects in the outline', () => {
  const unregister: Array<() => void> = []
  afterEach(() => {
    unregister.splice(0).forEach((fn) => fn())
    document.body.innerHTML = ''
  })

  /** Rows in the order they're added. */
  function addRow(
    object: SheetObject,
    {variant = DEFAULT, collapsed = false} = {},
  ): ObjectRow {
    const row = {object, variant}
    const el = document.createElement('div')
    const parent = document.createElement('li')
    if (collapsed) parent.setAttribute('data-collapsed', '')
    parent.append(el)
    document.body.append(parent)
    unregister.push(registerObjectRow(el, row))
    return row
  }

  async function setup() {
    const {sheet, project, studio} = await setupTestSheet({
      staticOverrides: {byObject: {}},
    } as never)
    sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
    studio.publicApi.setSelection([])
    const make = (key: string, on: ISheet = sheet.publicApi) =>
      privateAPI(on.object(key, {x: 0}))
    const selected = () =>
      getOutlineSelection().map(
        (item) => (item as SheetObject).address.objectKey as string,
      )
    return {sheet, project, studio, make, selected}
  }

  test('a click on a row gives Details its slot back from Versions', async () => {
    const {make} = await setup()
    const a = addRow(make('a'))
    clickObjectRow(a, 'replace')
    toggleVersionsPanel(true)
    // Already selected: the click still shows it
    clickObjectRow(a, 'replace')
    expect(versionsPanelOpen.get()).toBe(false)
  })

  test('ctrl adds and removes, a plain click replaces', async () => {
    const {make, selected, studio, sheet} = await setup()
    const [a, b, c] = ['a', 'b', 'c'].map((key) => addRow(make(key)))
    clickObjectRow(a, 'replace')
    clickObjectRow(c, 'toggle')
    clickObjectRow(b, 'toggle')
    expect(selected()).toEqual(['a', 'c', 'b'])
    clickObjectRow(c, 'toggle')
    expect(selected()).toEqual(['a', 'b'])
    studio.undo()
    expect(selected()).toEqual(['a', 'c', 'b'])
    clickObjectRow(b, 'replace')
    expect(selected()).toEqual(['b'])

    // A sheet is never one of several.
    studio.publicApi.setSelection([sheet.publicApi])
    clickObjectRow(a, 'toggle')
    expect(selected()).toEqual(['a'])
  })

  test('shift selects the visible rows from the last click', async () => {
    const {make, selected, studio} = await setup()
    const [a, , gsap, , e] = [
      addRow(make('a')),
      addRow(make('b'), {collapsed: true}),
      addRow(make('GSAP / tween')),
      addRow(make('d')),
      addRow(make('e')),
    ]
    clickObjectRow(a, 'replace')
    clickObjectRow(e, 'range')
    expect(selected()).toEqual(['a', 'd', 'e'])

    // The next range starts at the same row, and the clicked row is last.
    clickObjectRow(e, 'replace')
    clickObjectRow(a, 'range')
    expect(selected()).toEqual(['e', 'd', 'a'])

    // GSAP rows are only selected alone.
    clickObjectRow(gsap, 'range')
    expect(selected()).toEqual(['GSAP / tween'])
    clickObjectRow(a, 'toggle')
    expect(selected()).toEqual(['a'])

    // Selected some other way
    studio.publicApi.setSelection([e.object.publicApi])
    unregister.splice(0, 1)[0]()
    clickObjectRow(e, 'range')
    expect(selected()).toEqual(['e'])
  })

  test('a folder adds the objects in it, or takes them out', async () => {
    const {make, selected} = await setup()
    const [a, b, c] = ['a', 'b', 'c'].map((key) => addRow(make(key)))
    clickObjectRow(a, 'replace')
    toggleObjectRows([b, c])
    expect(selected()).toEqual(['a', 'b', 'c'])
    toggleObjectRows([b, c])
    expect(selected()).toEqual(['a'])
    clickObjectRow(b, 'toggle')
    toggleObjectRows([b, c])
    expect(selected()).toEqual(['a', 'b', 'c'])
  })

  test('one variant of a sheet at a time, on several sheets', async () => {
    const {make, selected, sheet, project} = await setup()
    const [a, b] = ['a', 'b'].map((key) => addRow(make(key)))
    const other = addRow(make('c', project.sheet('Other')))
    const inMobile = addRow(b.object, {variant: MOBILE})
    clickObjectRow(a, 'replace')
    clickObjectRow(other, 'toggle')
    expect(selected()).toEqual(['a', 'c'])
    clickObjectRow(inMobile, 'toggle')
    expect(selected()).toEqual(['b'])
    expect(getStudioActiveSequenceVariant(sheet.address)).toBe(MOBILE)
    setStudioActiveSequenceVariant(sheet.address, DEFAULT)
  })

  test('the menu acts on all of them, in one undo step', async () => {
    const {make, selected, studio, sheet} = await setup()
    const [a, b, c] = ['a', 'b', 'c'].map((key) => addRow(make(key)))
    studio.transaction(({set}) => {
      set(a.object.propsP.x as never, 1)
      set(b.object.propsP.x as never, 2)
    })
    const xs = () =>
      [a, b].map(({object}) => (object.publicApi.value as {x: number}).x)
    const run = (label: string) =>
      selectionMenuItemsD.getValue().find((item) => item.label === label)!
        .callback!({} as never)

    clickObjectRow(a, 'replace')
    expect(selectionMenuItemsD.getValue()).toEqual([])
    clickObjectRow(b, 'toggle')
    selectRowForMenu(b)
    expect(selected()).toEqual(['a', 'b'])
    // Nothing for objects that the code made.
    expect(
      selectionMenuItemsD.getValue().map(({label}) => label),
    ).not.toContain('Delete 2 objects')

    run('Reset all to default')
    expect(xs()).toEqual([0, 0])
    studio.undo()
    expect(xs()).toEqual([1, 2])

    run('Override in variant: mobile')
    const overridden = () =>
      [a, b].map(({object}) =>
        isObjectOverriddenInVariant(
          sheet.address,
          MOBILE,
          object.address.objectKey,
        ),
      )
    expect(overridden()).toEqual([true, true])
    expect(selected()).toEqual(['a', 'b'])
    run('Remove overrides')
    expect(overridden()).toEqual([false, false])

    selectRowForMenu(c)
    expect(selected()).toEqual(['c'])
  })
})
