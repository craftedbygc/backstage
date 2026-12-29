/*
 * @jest-environment node
 */
test('can be imported on a server', async () => {
  expect(typeof HTMLElement).toBe('undefined')
  const {createControl} = await import('./index')
  expect(typeof createControl).toBe('function')
})
