import React from 'react'
import styles from './notify.module.css'
import type {
  NotificationType,
  Notify,
  Notifiers,
} from '@unseenco/backstage-shared/notify'
import {useVal} from '@unseenco/backstage/react'
import getStudio from './getStudio'
import {marked} from 'marked'
import useTooltip from './uiComponents/Popover/useTooltip'
import MinimalTooltip from './uiComponents/Popover/MinimalTooltip'
import {useLayoutMode} from './UIRoot/LayoutModeContext'
import {notificationsStore, useStudioNotifications} from './notificationsStore'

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
export function formatNotificationAge(createdAt: number, now: number) {
  const minutes = Math.floor(Math.max(0, now - createdAt) / 60000)
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h`
  return `${Math.floor(hours / 24)} d`
}

/** Re-renders every 30s so notification ages stay current. */
const NowContext = React.createContext<number>(0)

const NotificationItem: React.FC<{
  type: NotificationType
  title: string
  message: string
  docs: Array<{url: string; title: string}>
  createdAt: number
  onDismiss: () => void
}> = ({type, title, message, docs, createdAt, onDismiss}) => {
  const now = React.useContext(NowContext) || Date.now()
  return (
    <div className={styles.item} data-type={type}>
      <Icon type={type} />
      <div className={styles.body}>
        <div className={styles.top}>
          <span className={styles.title}>{title}</span>
          <span className={styles.time}>
            {formatNotificationAge(createdAt, now)}
          </span>
        </div>
        <div
          className={styles.message}
          dangerouslySetInnerHTML={{__html: marked.parse(message)}}
        />
        {docs.length > 0 && (
          <div className={styles.links}>
            {docs.map((doc, i) => (
              <a key={i} target="_blank" href={doc.url}>
                Docs: {doc.title}
              </a>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        className={styles.dismiss}
        aria-label="Dismiss"
        title="Dismiss"
        onClick={onDismiss}
      >
        <DismissIcon />
      </button>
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

export const useEmptyNotificationsTooltip = () => {
  const {hasNotifications} = useNotifications()

  return useTooltip({enabled: !hasNotifications}, () => (
    <MinimalTooltip>
      <div className={styles.empty}>
        <span className={styles.title}>No notifications</span>
        Notifications will appear here when you get them.
      </div>
    </MinimalTooltip>
  ))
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

  if (!open) return null

  return (
    <section
      className={styles.panel}
      data-layout={isDocked ? 'docked' : 'floating'}
      aria-label="Notifications"
      style={
        isDocked
          ? ({
              top: `${toolbarHeight + 8}px`,
              '--max-height': `calc(100vh - ${toolbarHeight + 16}px)`,
            } as React.CSSProperties)
          : undefined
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
        <div className={styles.list}>
          {notifications.map((n) => (
            <NotificationItem
              key={n.id}
              type={n.type}
              title={n.title}
              message={n.message}
              docs={n.docs}
              createdAt={n.createdAt}
              onDismiss={() => notificationsStore.dismiss(n.id)}
            />
          ))}
        </div>
      </NowContext.Provider>
      <div className={styles.foot}>
        Notifications stay until you dismiss or clear them.
      </div>
    </section>
  )
}

export const useNotifications = () => {
  const notifications = useStudioNotifications()

  return {
    hasNotifications: notifications.length > 0,
  }
}
