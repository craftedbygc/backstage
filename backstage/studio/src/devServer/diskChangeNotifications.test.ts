import {createNotificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {
  keptDiskChangeNotification,
  loadedDiskChangeNotification,
} from './diskChangeNotifications'

describe('disk change notifications', () => {
  test('after Keep, records the choice and offers Reload from disk', () => {
    const store = createNotificationsStore()
    const reload = jest.fn()
    const id = store.add(keptDiskChangeNotification('demo', reload), true)
    const [n] = store.getSnapshot()
    expect(n.title).toBe('Kept your state for demo')
    expect(n.read).toBe(false)
    expect(n.actions.map((a) => a.label)).toEqual(['Reload from disk'])
    void store.runAction(id, 0)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot()).toHaveLength(0)
  })

  test('after Load, records the choice with no actions', () => {
    const store = createNotificationsStore()
    store.add(loadedDiskChangeNotification('demo'), true)
    const [n] = store.getSnapshot()
    expect(n.type).toBe('success')
    expect(n.title).toBe('Loaded demo from its file')
    expect(n.actions).toEqual([])
  })
})
