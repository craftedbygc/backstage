import {boxAround, placeCard, placeRing} from './tourPlacement'
import type {Box} from './tourPlacement'

const view = {width: 1440, height: 900}
const card = {width: 300, height: 160}

const overlaps = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height

const targets: [name: string, box: Box][] = [
  ['the outline', {left: 8, top: 52, width: 240, height: 560}],
  ['the details pane', {left: 1150, top: 52, width: 282, height: 560}],
  ['the sequencer', {left: 8, top: 620, width: 1424, height: 272}],
  [
    'a toolbar button at the right',
    {left: 1370, top: 10, width: 28, height: 28},
  ],
  [
    'a prop low in the details pane',
    {left: 1150, top: 870, width: 282, height: 28},
  ],
]

test.each(targets)('the card is beside %s, inside the window', (_, target) => {
  const at = placeCard(target, card, view)
  expect(overlaps({...at, ...card}, target)).toBe(false)
  expect(at.left).toBeGreaterThanOrEqual(0)
  expect(at.top).toBeGreaterThanOrEqual(0)
  expect(at.left + card.width).toBeLessThanOrEqual(view.width)
  expect(at.top + card.height).toBeLessThanOrEqual(view.height)
})

test('beside a prop, the card leaves the props around it in view', () => {
  const prop = {left: 1150, top: 250, width: 282, height: 28}
  expect(placeCard(prop, card, view).left).toBe(1150 - card.width - 12)
})

test('the card is centred without a target', () => {
  expect(placeCard(undefined, card, view)).toEqual({left: 570, top: 370})
})

test('with no room beside the target, the card is over it and in the window', () => {
  const at = placeCard({left: 0, top: 0, ...view}, card, view)
  expect(at).toEqual({left: 1128, top: 728})
})

test('in a window smaller than the card, its top left corner shows', () => {
  expect(placeCard(undefined, card, {width: 200, height: 100})).toEqual({
    left: 12,
    top: 12,
  })
})

test('the ring stays in the window', () => {
  const ring = placeRing({left: 0, top: 0, ...view}, view)
  expect(ring).toEqual({left: 1, top: 1, width: 1438, height: 898})
})

test('one box goes around several parts', () => {
  expect(
    boxAround([
      {left: 10, top: 5, width: 20, height: 10},
      {left: 40, top: 0, width: 10, height: 30},
    ]),
  ).toEqual({left: 10, top: 0, width: 40, height: 30})
})
