import {Group} from 'three'
import type {ISheetObject} from '@unseenco/backstage'
import {
  onObjectRegistryChange,
  registerObjectLink,
  unregisterObjectLink,
} from './objectRegistry'

describe('objectRegistry notifications', () => {
  it('coalesces many changes into one microtask', async () => {
    const listener = jest.fn()
    const unsubscribe = onObjectRegistryChange(listener)
    const objects = Array.from({length: 5}, () => new Group())
    const sheetObject = {} as ISheetObject
    for (const object of objects) registerObjectLink(object, sheetObject)
    expect(listener).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(listener).toHaveBeenCalledTimes(1)

    unregisterObjectLink(objects[0], sheetObject)
    await Promise.resolve()
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })
})
