import {createNotificationsStore} from './notificationsStore'

const base = {type: 'info' as const, message: 'Body', docs: []}

describe('notifications store', () => {
  test('keeps the newest first, with ids and timestamps', () => {
    let t = 100
    const store = createNotificationsStore(() => t++)
    store.add({...base, title: 'First'})
    store.add({...base, title: 'Second'})
    const items = store.getSnapshot()
    expect(items.map((n) => n.title)).toEqual(['Second', 'First'])
    expect(items.map((n) => n.createdAt)).toEqual([101, 100])
    expect(new Set(items.map((n) => n.id)).size).toBe(2)
  })

  test('drops a duplicate title and message unless asked not to', () => {
    const store = createNotificationsStore()
    const a = store.add({...base, title: 'Saved'})
    expect(store.add({...base, title: 'Saved'})).toBe(a)
    expect(store.getSnapshot()).toHaveLength(1)
    store.add({...base, title: 'Saved'}, true)
    expect(store.getSnapshot()).toHaveLength(2)
    // A different message is a different notification.
    store.add({...base, title: 'Saved', message: 'Other'})
    expect(store.getSnapshot()).toHaveLength(3)
  })

  test('a dismissed notification can be shown again', () => {
    const store = createNotificationsStore()
    const id = store.add({...base, title: 'Saved'})
    store.dismiss(id)
    expect(store.getSnapshot()).toHaveLength(0)
    store.add({...base, title: 'Saved'})
    expect(store.getSnapshot()).toHaveLength(1)
  })

  test('tells subscribers about changes, and only about changes', () => {
    const store = createNotificationsStore()
    const listener = jest.fn()
    const unsubscribe = store.subscribe(listener)
    const id = store.add({...base, title: 'A'})
    store.add({...base, title: 'A'}) // duplicate: no change
    store.dismiss('missing')
    store.dismiss(id)
    store.clear() // already empty
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
    store.add({...base, title: 'B'})
    expect(listener).toHaveBeenCalledTimes(2)
  })

  test('clear empties the list and keeps the snapshot stable otherwise', () => {
    const store = createNotificationsStore()
    store.add({...base, title: 'A'})
    const snapshot = store.getSnapshot()
    expect(store.getSnapshot()).toBe(snapshot)
    store.clear()
    expect(store.getSnapshot()).toEqual([])
  })
})
