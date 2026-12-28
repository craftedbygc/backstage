/**
 * What this browser remembers about publish requests, by version id (with the
 * time of the request, where asking again should count as new).
 */
type RequestMemory = {
  /** Requests a developer's page has shown as a toast. */
  seen: string[]
  /** Requests whose notification was closed here. */
  closed: string[]
  /** Versions someone asked for in this browser: a key doesn't say who. */
  asked: string[]
  /** Versions this browser said are live. */
  live: string[]
}

const STORAGE_KEY = 'backstage.publishRequests'
const MOST = 200

const EMPTY: RequestMemory = {seen: [], closed: [], asked: [], live: []}

/** Used when storage is blocked: lasts for this page only. */
let fallback = EMPTY

export function readRequestMemory(): RequestMemory {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const stored = JSON.parse(raw) as Partial<RequestMemory>
    const list = (value: unknown) =>
      Array.isArray(value) ? (value as string[]) : []
    return {
      seen: list(stored.seen),
      closed: list(stored.closed),
      asked: list(stored.asked),
      live: list(stored.live),
    }
  } catch {
    return fallback
  }
}

function write(memory: RequestMemory) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memory))
    fallback = EMPTY
  } catch {
    fallback = memory
  }
}

export function remember(what: keyof RequestMemory, id: string) {
  const memory = readRequestMemory()
  if (memory[what].includes(id)) return
  write({...memory, [what]: [...memory[what], id].slice(-MOST)})
}

export function forget(what: keyof RequestMemory, id: string) {
  const memory = readRequestMemory()
  if (!memory[what].includes(id)) return
  write({...memory, [what]: memory[what].filter((x) => x !== id)})
}
