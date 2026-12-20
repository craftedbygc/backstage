import {useSyncExternalStore} from 'react'
import type {NotificationType} from '@unseenco/backstage-shared/notify'

/** A button on a notification. Clicking it runs `run`, then dismisses it. */
export type NotificationAction = {
  label: string
  run: () => void | Promise<void>
  /** Draws the button as the primary one. */
  primary?: boolean
}

export type StudioNotification = {
  id: string
  type: NotificationType
  title: string
  /** Markdown. */
  message: string
  docs: Array<{url: string; title: string}>
  createdAt: number
  /** False until the notifications panel has shown it. */
  read: boolean
  actions: readonly NotificationAction[]
}

export type NewStudioNotification = Omit<
  StudioNotification,
  'id' | 'createdAt' | 'read' | 'actions'
> & {actions?: readonly NotificationAction[]}

type Listener = () => void

/**
 * Studio's notifications: a list, newest first, that stays until each item is
 * dismissed or the list is cleared. Each is unread until the notifications
 * panel has shown it. The notifications panel and the toolbar bell read it
 * with `useStudioNotifications()`.
 */
export function createNotificationsStore(now: () => number = Date.now) {
  let items: readonly StudioNotification[] = []
  let nextId = 1
  const listeners = new Set<Listener>()

  const set = (next: readonly StudioNotification[]) => {
    items = next
    for (const listener of listeners) listener()
  }

  const store = {
    /**
     * Adds a notification, unread, and returns its id. Unless
     * `allowDuplicates`, one with the same title and message as a shown one
     * is dropped: that one becomes unread again and its id is returned.
     */
    add(notification: NewStudioNotification, allowDuplicates = false): string {
      if (!allowDuplicates) {
        const same = items.find(
          (n) =>
            n.title === notification.title &&
            n.message === notification.message,
        )
        if (same) {
          if (same.read) {
            set(items.map((n) => (n === same ? {...n, read: false} : n)))
          }
          return same.id
        }
      }
      const id = String(nextId++)
      set([
        {
          ...notification,
          actions: notification.actions ?? [],
          id,
          createdAt: now(),
          read: false,
        },
        ...items,
      ])
      return id
    },
    dismiss(id: string) {
      if (!items.some((n) => n.id === id)) return
      set(items.filter((n) => n.id !== id))
    },
    clear() {
      if (items.length === 0) return
      set([])
    },
    /** Marks every notification read. */
    markAllRead() {
      if (items.every((n) => n.read)) return
      set(items.map((n) => (n.read ? n : {...n, read: true})))
    },
    /**
     * Runs one of a notification's actions and dismisses the notification.
     * Does nothing if the notification is gone (an action answers once).
     */
    runAction(id: string, index: number): void | Promise<void> {
      const action = items.find((n) => n.id === id)?.actions[index]
      if (!action) return
      store.dismiss(id)
      return action.run()
    },
    getSnapshot(): readonly StudioNotification[] {
      return items
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
  return store
}

export type NotificationsStore = ReturnType<typeof createNotificationsStore>

export const notificationsStore = createNotificationsStore()

/** The current notifications, newest first; re-renders when they change. */
export function useStudioNotifications(
  store: NotificationsStore = notificationsStore,
): readonly StudioNotification[] {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
