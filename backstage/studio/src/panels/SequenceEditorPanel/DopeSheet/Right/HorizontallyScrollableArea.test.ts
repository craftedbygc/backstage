/*
 * @jest-environment jsdom
 */
// The tracks are drawn from 0, and the area's `scrollLeft` moves them to the
// start of the shown range. That has to work before there are any rows, as a
// later one doesn't set it again.
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {Atom} from '@unseenco/backstage/dataverse'
import {act, createElement} from 'react'
import {createRoot} from 'react-dom/client'
import HorizontallyScrollableArea from './HorizontallyScrollableArea'

jest.mock('@unseenco/backstage/studio/uiComponents/useDrag', () => ({
  __esModule: true,
  default: () => [false],
}))
jest.mock('./useDragPlayheadHandlers', () => ({
  useDragPlayheadHandlers: () => {},
}))

// jsdom has no layout. A browser holds `scrollLeft` to what the content covers,
// and a box with no height covers nothing.
const scrolled = new WeakMap<Element, number>()
Object.defineProperty(HTMLElement.prototype, 'scrollLeft', {
  configurable: true,
  get(this: HTMLElement) {
    return scrolled.get(this) ?? 0
  },
  set(this: HTMLElement, left: number) {
    const covered = Array.from(this.children as HTMLCollectionOf<HTMLElement>)
      .filter((child) => parseFloat(child.style.height) > 0)
      .map((child) => parseFloat(child.style.width))
    scrolled.set(this, Math.min(left, Math.max(0, ...covered)))
  },
})

it('scrolls to the start of the range while it has no rows', async () => {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
  const layout = new Atom({
    leftDims: {width: 200},
    scaledSpace: {leftPadding: 10, fromUnitSpace: (u: number) => u * 100},
    clippedSpace: {range: {start: 3, end: 5}},
  })
  const container = document.createElement('div')
  const root = createRoot(container)

  await act(async () => {
    root.render(
      createElement(HorizontallyScrollableArea, {
        layoutP: layout.pointer as $IntentionalAny,
        height: 100,
        // An empty list of rows: as wide as they are, and no height
        children: createElement('ul', {style: {width: '1000000px'}}),
      }),
    )
  })

  expect((container.firstChild as HTMLElement).scrollLeft).toBe(300)

  await act(async () => root.unmount())
})
