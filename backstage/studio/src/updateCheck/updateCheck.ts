import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {pickUpdate, tagsFor} from './versions'

/**
 * Tells the developer when a newer `@unseenco/backstage` is on npm. It asks
 * the public registry at most once a day, sending no cookies, referrer or
 * project data. Every failure is silent.
 */
// One small manifest per tag: npm's dist-tags endpoint sends no CORS header.
const PACKAGE_URL = 'https://registry.npmjs.org/@unseenco%2fbackstage/'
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
 * The version behind each tag, or `undefined` if npm doesn't have it.
 */
async function versionOf(tag: string): Promise<string | undefined> {
  const response = await fetch(PACKAGE_URL + encodeURIComponent(tag), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) return undefined
  return ((await response.json()) as {version?: string}).version
}

/**
 * The dist-tags, from the last day's answer if there is one. The time is
 * recorded before asking, so a blocked or failed request isn't retried until
 * tomorrow. Without storage this throws, and nothing is asked at all.
 */
async function distTags(current: string, now: number): Promise<Stored['tags']> {
  const {checkedAt, tags} = read()
  if (checkedAt && now - checkedAt < CHECK_EVERY_MS) return tags
  if (navigator.onLine === false) return tags
  write({checkedAt: now})
  const latest = Object.fromEntries(
    await Promise.all(
      tagsFor(current).map(async (tag) => [tag, await versionOf(tag)]),
    ),
  )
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
    const version = pickUpdate(current, (await distTags(current, now)) ?? {})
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
