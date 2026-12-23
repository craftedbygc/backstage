/*
 * @jest-environment node
 */
import {isStudioRequested} from './studio-requested'

test('is off on a server', () => {
  expect(isStudioRequested()).toBe(false)
})
