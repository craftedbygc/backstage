import * as shared from '@unseenco/backstage-shared/devServerProtocol'
import * as local from './protocol'

test("the dev server's protocol matches Studio's copy", () => {
  // Functions are compared by source: each copy has its own.
  const comparable = (exports: object) =>
    Object.fromEntries(
      Object.entries(exports).map(([name, value]) => [
        name,
        typeof value === 'function' ? String(value) : value,
      ]),
    )
  expect(comparable(local)).toEqual(comparable(shared))
})
