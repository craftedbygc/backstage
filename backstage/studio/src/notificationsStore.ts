import {useSyncExternalStore} from 'react'
import type {NotificationType} from '@unseenco/backstage-shared/notify'

export type StudioNotification = {
  id: string
  type: NotificationType
  title: string
  /** Markdown. */
  message: string
  docs: Array<{url: string; title: string}>
  createdAt: number
}

type Listener = () => void

/**
 * Studio's notifications: a list, newest first, that stays until each item is
 * dismissed or the list is cleared. The notifications panel and the toolbar
 * bell read it with `useStudioNotifications()`.
 */
export function createNotificationsStore(now: () => number = Date.now) {
  let items: readonly StudioNotification[] = []
  let nextId = 1
  const listeners = new Set<Listener>()

  const set = (next: readonly StudioNotification[]) => {
    items = next
    for (const listener of listeners) listener()
  }

  return {
    /**
     * Adds a notification and returns its id. Unless `allowDuplicates`, one
     * with the same title and message as a shown one is dropped (and that
     * one's id is returned).
     */
    add(
      notification: Omit<StudioNotification, 'id' | 'createdAt'>,
      allowDuplicates = false,
    ): string {
      if (!allowDuplicates) {
        const same = items.find(
          (n) =>
            n.title === notification.title &&
            n.message === notification.message,
        )
        if (same) return same.id
      }
      const id = String(nextId++)
      set([{...notification, id, createdAt: now()}, ...items])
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
}

export type NotificationsStore = ReturnType<typeof createNotificationsStore>

export const notificationsStore = createNotificationsStore()

/** The current notifications, newest first; re-renders when they change. */
export function useStudioNotifications(
  store: NotificationsStore = notificationsStore,
): readonly StudioNotification[] {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
