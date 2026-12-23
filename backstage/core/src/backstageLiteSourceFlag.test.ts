import './backstageLiteSourceFlag'

const flags = globalThis as {__BACKSTAGE_FORCE_LITE__?: boolean}
afterAll(() => {
  delete flags.__BACKSTAGE_FORCE_LITE__
})

test('studio-lite puts core in Lite mode only when loaded from source', () => {
  // The tests with BACKSTAGE_LITE_TEST=1 are compiled like the built package.
  const isBuiltPackage = process.env.BACKSTAGE_LITE_TEST === '1'
  expect(flags.__BACKSTAGE_FORCE_LITE__).toBe(isBuiltPackage ? undefined : true)
})
