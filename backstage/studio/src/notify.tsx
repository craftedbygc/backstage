import React from 'react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import styles from './notify.module.css'
import type {
  NotificationType,
  Notify,
  Notifiers,
} from '@unseenco/backstage-shared/notify'
import {useVal} from '@unseenco/backstage/react'
import getStudio from './getStudio'
import {marked} from 'marked'
import {useLayoutMode} from './UIRoot/LayoutModeContext'
import {notificationsStore, useStudioNotifications} from './notificationsStore'
import type {StudioNotification} from './notificationsStore'
import {Button} from './primitives/Button/Button'
import {studioLayers} from './styles/layers'

//region Notification item
const icons: Record<NotificationType, React.ReactNode> = {
  success: <path d="m3.5 8.5 3 3 6-7" />,
  error: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="m6 6 4 4" />
      <path d="m10 6-4 4" />
    </>
  ),
  warning: (
    <>
      <path d="M8 2.5 14 13H2L8 2.5Z" />
      <path d="M8 6.5v3" />
      <path d="M8 11.3v.1" />
    </>
  ),
  info: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 7.2v3.6" />
      <path d="M8 5.2v.1" />
    </>
  ),
}

const Icon: React.FC<{type: NotificationType}> = ({type}) => (
  <span className={styles.icon}>
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={type === 'success' ? 1.6 : 1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[type]}
    </svg>
  </span>
)

const DismissIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 4l8 8" />
    <path d="M12 4l-8 8" />
  </svg>
)

/** `now`, `4 min`, `2 h`, `3 d` */
function formatNotificationAge(createdAt: number, now: number) {
  const minutes = Math.floor(Math.max(0, now - createdAt) / 60000)
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h`
  return `${Math.floor(hours / 24)} d`
}

/** Re-renders every 30s so notification ages stay current. */
const NowContext = React.createContext<number>(0)

export const NotificationMessage: React.FC<
  Pick<StudioNotification, 'message' | 'plainText'>
> = ({message, plainText}) =>
  plainText ? (
    <div className={styles.message} data-plain="">
      {message}
    </div>
  ) : (
    <div
      className={styles.message}
      dangerouslySetInnerHTML={{__html: marked.parse(message)}}
    />
  )

const NotificationItem: React.FC<{
  notification: StudioNotification
  /** Set on a toast: dismissing it hides the toast, and keeps the notification. */
  onDismiss?: () => void
}> = ({notification, onDismiss}) => {
  const {id, type, title, message, plainText, docs, createdAt, read, actions} =
    notification
  const now = React.useContext(NowContext) || Date.now()
  return (
    <div
      className={styles.item}
      data-type={type}
      data-unread={read ? undefined : ''}
    >
      {!read && !onDismiss && (
        <span className={styles.unread} aria-label="Unread" />
      )}
      <Icon type={type} />
      <div className={styles.body}>
        <div className={styles.top}>
          <span className={styles.title}>{title}</span>
          <span className={styles.time}>
            {formatNotificationAge(createdAt, now)}
          </span>
        </div>
        <NotificationMessage message={message} plainText={plainText} />
        {docs.length > 0 && (
          <div className={styles.links}>
            {docs.map((doc, i) => (
              <a key={i} target="_blank" href={doc.url}>
                Docs: {doc.title}
              </a>
            ))}
          </div>
        )}
        {actions.length > 0 && (
          <div className={styles.actions}>
            {actions.map((action, i) => (
              <Button
                key={i}
                className={styles.action}
                variant={action.primary ? 'primary' : 'secondary'}
                onClick={() => void notificationsStore.runAction(id, i)}
              >
                {action.label}
              </Button>
            ))}
          </div>
        )}
      </div>
      <Tooltip content="Dismiss">
        <button
          type="button"
          className={styles.dismiss}
          aria-label="Dismiss"
          onClick={() =>
            onDismiss ? onDismiss() : notificationsStore.dismiss(id)
          }
        >
          <DismissIcon />
        </button>
      </Tooltip>
    </div>
  )
}
//endregion

/**
 * Creates handlers for different types of notifications. A notification with
 * the same title and message as one already shown is dropped unless
 * `allowDuplicates`.
 */
const createHandler =
  (type: NotificationType): Notify =>
  (title, message, docs = [], allowDuplicates = false) => {
    notificationsStore.add({type, title, message, docs}, allowDuplicates)
  }

export const notify: Notifiers = {
  warning: createHandler('warning'),
  success: createHandler('success'),
  info: createHandler('info'),
  error: createHandler('error'),
}

function useNow(enabled: boolean) {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    if (!enabled) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [enabled])
  return now
}

const TOAST_MS = 6000

/**
 * Toasts for notifications that arrive while the panel is closed. Each hides
 * after a few seconds (not while hovered), or on a click; the notification
 * itself stays in the panel, unread. None show while the panel is open.
 */
const Toasts: React.FC<{panelOpen: boolean}> = ({panelOpen}) => {
  const notifications = useStudioNotifications()
  const {isDocked, toolbarHeight} = useLayoutMode()
  const [visible, setVisible] = React.useState<string[]>([])
  // Unread notifications already toasted (or there before the first render):
  // an id leaves once it's read, so one that comes back unread toasts again.
  const toasted = React.useRef<Set<string> | undefined>(undefined)
  toasted.current ??= new Set(
    notifications.filter((n) => !n.read).map((n) => n.id),
  )

  React.useEffect(() => {
    const seen = toasted.current!
    const fresh: string[] = []
    for (const n of notifications) {
      if (n.read) seen.delete(n.id)
      else if (!seen.has(n.id)) {
        seen.add(n.id)
        if (!panelOpen && !n.quiet) fresh.push(n.id)
      }
    }
    const ids = new Set(notifications.map((n) => n.id))
    setVisible((current) => {
      if (panelOpen) return current.length ? [] : current
      const next = [...fresh, ...current].filter((id) => ids.has(id))
      return next.length === current.length &&
        next.every((id, i) => id === current[i])
        ? current
        : next
    })
  }, [notifications, panelOpen])

  const hide = React.useCallback(
    (id: string) => setVisible((current) => current.filter((i) => i !== id)),
    [],
  )

  const shown = notifications.filter((n) => visible.includes(n.id))
  if (panelOpen || shown.length === 0) return null

  return (
    <div
      className={styles.toasts}
      data-layout={isDocked ? 'docked' : 'floating'}
      role="region"
      aria-label="New notifications"
      style={
        isDocked
          ? {zIndex: studioLayers.notifications, top: `${toolbarHeight + 16}px`}
          : {zIndex: studioLayers.notifications}
      }
    >
      {shown.map((n) => (
        <Toast key={n.id} notification={n} onHide={() => hide(n.id)} />
      ))}
    </div>
  )
}

const Toast: React.FC<{
  notification: StudioNotification
  onHide: () => void
}> = ({notification, onHide}) => {
  const [paused, setPaused] = React.useState(false)
  React.useEffect(() => {
    if (paused) return
    const timer = setTimeout(onHide, TOAST_MS)
    return () => clearTimeout(timer)
  }, [paused, onHide])

  return (
    <div
      className={styles.toast}
      data-testid="Toast"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('button, a')) onHide()
      }}
    >
      <NotificationItem notification={notification} onDismiss={onHide} />
    </div>
  )
}

/**
 * The notifications panel, shown while the toolbar's bell is on and there is
 * something to show. Newest first; each stays until dismissed or cleared.
 */
export const Notifier = () => {
  const notifications = useStudioNotifications()
  const {isDocked, toolbarHeight} = useLayoutMode()

  const pinNotifications =
    useVal(getStudio().atomP.ahistoric.pinNotifications) ?? false
  const open = pinNotifications && notifications.length > 0
  const now = useNow(open)

  // What the panel shows counts as read once it closes, so while it's open
  // the dots still mark what came in since it was last open.
  React.useEffect(() => {
    if (!open) return
    return () => notificationsStore.markAllRead()
  }, [open])

  if (!open) return <Toasts panelOpen={false} />

  return (
    <>
      <Toasts panelOpen />
      <section
        className={styles.panel}
        data-layout={isDocked ? 'docked' : 'floating'}
        aria-label="Notifications"
        style={
          isDocked
            ? ({
                zIndex: studioLayers.notifications,
                top: `${toolbarHeight + 8}px`,
                '--max-height': `calc(100vh / var(--studio-scale, 1) - ${toolbarHeight + 16}px)`,
              } as React.CSSProperties)
            : {zIndex: studioLayers.notifications}
        }
      >
        <div className={styles.head}>
          <h2 className={styles.heading}>
            Notifications{' '}
            <span className={styles.count}>{notifications.length}</span>
          </h2>
          <button
            type="button"
            className={styles.clear}
            onClick={() => notificationsStore.clear()}
          >
            Clear
          </button>
        </div>
        <NowContext.Provider value={now}>
          <ScrollArea viewportClassName={styles.list}>
            {notifications.map((n) => (
              <NotificationItem key={n.id} notification={n} />
            ))}
          </ScrollArea>
        </NowContext.Provider>
        <div className={styles.foot}>
          Notifications stay until you dismiss or clear them.
        </div>
      </section>
    </>
  )
}

export const useNotifications = () => {
  const notifications = useStudioNotifications()

  return {
    hasNotifications: notifications.length > 0,
    hasUnread: notifications.some((n) => !n.read),
  }
}
