import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {pickUpdate} from './versions'

/**
 * Tells the developer when a newer `@unseenco/backstage` is on npm. It asks
 * the public registry for the package's dist-tags at most once a day, sending
 * no cookies, referrer or project data. Every failure is silent.
 */
const DIST_TAGS_URL =
  'https://registry.npmjs.org/-/package/@unseenco%2fbackstage/dist-tags'
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000

export const UPDATE_CHECK_KEY = 'backstage-studio.updateCheck'

type Stored = {
  checkedAt?: number
  tags?: Record<string, unknown>
  /** The version that has had its toast. */
  announced?: string
  /** The version the developer dismissed. */
  dismissed?: string
}

function read(): Stored {
  const raw = localStorage.getItem(UPDATE_CHECK_KEY)
  try {
    return (raw && JSON.parse(raw)) || {}
  } catch {
    return {}
  }
}

function write(changes: Stored): void {
  localStorage.setItem(
    UPDATE_CHECK_KEY,
    JSON.stringify({...read(), ...changes}),
  )
}

/**
 * The dist-tags, from the last day's answer if there is one. The time is
 * recorded before asking, so a blocked or failed request isn't retried until
 * tomorrow. Without storage this throws, and nothing is asked at all.
 */
async function distTags(now: number): Promise<Stored['tags']> {
  const {checkedAt, tags} = read()
  if (checkedAt && now - checkedAt < CHECK_EVERY_MS) return tags
  if (navigator.onLine === false) return tags
  write({checkedAt: now})
  const response = await fetch(DIST_TAGS_URL, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) return tags
  const latest = (await response.json()) as Stored['tags']
  write({tags: latest})
  return latest
}

/**
 * Checks, and adds a notification if there is something new. Returns a
 * function that takes it away again, without counting as a dismissal.
 */
export function startUpdateCheck(
  current: string,
  now: number = Date.now(),
): () => void {
  let stopped = false
  let remove: (() => void) | undefined

  void (async () => {
    const version = pickUpdate(current, (await distTags(now)) ?? {})
    const {announced, dismissed} = read()
    if (stopped || !version || version === dismissed) return
    write({announced: version})

    const id = notificationsStore.add({
      type: 'info',
      title: `Backstage.js ${version} is available`,
      message: `You’re on ${current}. Update \`@unseenco/backstage\` with your package manager. You can turn these notices off in Settings.`,
      docs: [
        {
          title: 'Versions on npm',
          url: 'https://www.npmjs.com/package/@unseenco/backstage?activeTab=versions',
        },
      ],
      // One toast per version; after that it waits behind the bell.
      quiet: announced === version,
      onDismiss: () => {
        if (stopped) return
        try {
          write({dismissed: version})
        } catch {}
      },
    })
    remove = () => notificationsStore.dismiss(id)
  })().catch(() => {})

  return () => {
    stopped = true
    remove?.()
  }
}
