import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {createNotificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {createDiskChangeNotifier} from './diskChangeNotifications'

const change = (projectId: string, revision: string) => ({
  change: {projectId: projectId as ProjectId, revision},
  hasUnsaved: false,
})

describe('disk change notifications', () => {
  test('raises one notification per change, with Reload from disk / Keep mine', () => {
    const store = createNotificationsStore()
    const resolve = jest.fn()
    const notifier = createDiskChangeNotifier(store, resolve)
    notifier.sync([change('a', 'r1')])
    notifier.sync([change('a', 'r1')])
    const items = store.getSnapshot()
    expect(items).toHaveLength(1)
    expect(items[0].type).toBe('warning')
    expect(items[0].actions.map((a) => a.label)).toEqual([
      'Reload from disk',
      'Keep mine',
    ])

    void store.runAction(items[0].id, 0)
    expect(resolve).toHaveBeenCalledWith(change('a', 'r1').change, 'load')
    expect(store.getSnapshot()).toHaveLength(0)
  })

  test('Keep mine answers keep', () => {
    const store = createNotificationsStore()
    const resolve = jest.fn()
    createDiskChangeNotifier(store, resolve).sync([change('a', 'r1')])
    void store.runAction(store.getSnapshot()[0].id, 1)
    expect(resolve).toHaveBeenCalledWith(change('a', 'r1').change, 'keep')
  })

  test('a dismissed change is not raised again', () => {
    const store = createNotificationsStore()
    const notifier = createDiskChangeNotifier(store, jest.fn())
    notifier.sync([change('a', 'r1')])
    store.dismiss(store.getSnapshot()[0].id)
    notifier.sync([change('a', 'r1')])
    expect(store.getSnapshot()).toHaveLength(0)
  })

  test('a newer change replaces the older one for the same project only', () => {
    const store = createNotificationsStore()
    const notifier = createDiskChangeNotifier(store, jest.fn())
    notifier.sync([change('a', 'r1'), change('b', 'r1')])
    notifier.sync([change('a', 'r2'), change('b', 'r1')])
    expect(store.getSnapshot().map((n) => n.title)).toEqual([
      "a's state file changed",
      "b's state file changed",
    ])
    expect(store.getSnapshot()).toHaveLength(2)
  })

  test('the likely answer is primary', () => {
    const store = createNotificationsStore()
    const notifier = createDiskChangeNotifier(store, jest.fn())
    notifier.sync([{...change('a', 'r1'), hasUnsaved: true}])
    notifier.sync([change('b', 'r1')])
    const [b, a] = store.getSnapshot()
    expect(a.actions.map((x) => !!x.primary)).toEqual([false, true])
    expect(b.actions.map((x) => !!x.primary)).toEqual([true, false])
  })
})
