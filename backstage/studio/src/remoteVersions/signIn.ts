import {
  STUDIO_SESSION_PREFIX,
  STUDIO_SIGN_IN_MESSAGE,
} from '@unseenco/backstage-shared/studioAuthProtocol'
import type {
  StudioPerson,
  StudioSessionRequest,
  StudioSessionResponse,
} from '@unseenco/backstage-shared/studioAuthProtocol'

/**
 * Sign in to the Backstage server, as `studioAuthProtocol.ts` describes: a
 * popup, a one-time code handed back with `postMessage`, and a code exchange
 * that gives a session. The session is kept per server and site in
 * localStorage, and is never put in a URL or logged.
 */

export type SignInFailure = 'blocked' | 'cancelled' | 'no-access' | 'failed'

export type SignInResult =
  | {ok: true; person: StudioPerson}
  | {ok: false; error: SignInFailure; message: string}

export const SIGN_IN_MESSAGES: Record<SignInFailure, string> = {
  blocked:
    'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  cancelled: 'The sign-in window was closed before it finished.',
  'no-access': "That Google account doesn't have access to this site.",
  failed:
    "Sign-in didn't work. This site may not be set up for it: you can use a key instead.",
}

const fail = (error: SignInFailure): SignInResult => ({
  ok: false,
  error,
  message: SIGN_IN_MESSAGES[error],
})

type StoredSession = {
  session: string
  /** ISO date. */
  expiresAt: string
  person: StudioPerson
}

/** The popup, as far as sign-in needs it. */
export type SignInPopup = {
  readonly closed: boolean
  navigate(url: string): void
  focus(): void
  close(): void
}

/** The page's side of the sign-in, swappable for tests. */
export type SignInEnv = {
  /** The page's origin: the server only signs in origins the site lists. */
  origin: string
  /** Called from the click itself, so the popup isn't blocked. */
  open(): SignInPopup | null
  /** Listens to `message` events. Returns a stop function. */
  listen(handler: (e: {origin: string; data: unknown}) => void): () => void
  randomBytes(n: number): Uint8Array
  sha256(text: string): Promise<Uint8Array>
}

export type StudioSignInOptions = {
  /** The server's API root, including `/v1`. */
  endpoint: string
  site: string
  /** Where the session is kept: one per server and site. */
  storageId: string
  fetch?: typeof fetch
  env?: SignInEnv
  now?: () => number
  /**
   * After the popup closes without a message, wait this long for a late one
   * before calling it cancelled.
   */
  closedGraceMs?: number
}

const STORAGE_PREFIX = 'backstage.remoteVersions.session:'
const POLL_MS = 500

function storage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const isText = (v: unknown): v is string => typeof v === 'string' && v !== ''

function readStored(storageId: string): StoredSession | undefined {
  try {
    const raw = storage()?.getItem(STORAGE_PREFIX + storageId)
    if (!raw) return undefined
    const v = JSON.parse(raw) as Partial<StoredSession>
    if (
      !isText(v.session) ||
      !v.session.startsWith(STUDIO_SESSION_PREFIX) ||
      !isText(v.expiresAt) ||
      Number.isNaN(Date.parse(v.expiresAt)) ||
      !v.person ||
      !isText(v.person.id) ||
      typeof v.person.name !== 'string' ||
      typeof v.person.email !== 'string'
    )
      return undefined
    return {
      session: v.session,
      expiresAt: v.expiresAt,
      person: {id: v.person.id, name: v.person.name, email: v.person.email},
    }
  } catch {
    return undefined
  }
}

function writeStored(storageId: string, value: StoredSession | undefined) {
  const s = storage()
  if (!s) return
  try {
    if (value) s.setItem(STORAGE_PREFIX + storageId, JSON.stringify(value))
    else s.removeItem(STORAGE_PREFIX + storageId)
  } catch {
    // Blocked storage: the sign-in then lasts for this page only.
  }
}

/** The browser's side: `window.open`, `message` events and Web Crypto. */
export function browserSignInEnv(): SignInEnv {
  return {
    origin: location.origin,
    open() {
      const w = window.open(
        'about:blank',
        'backstage-sign-in',
        'popup,width=500,height=640',
      )
      if (!w) return null
      return {
        get closed() {
          return w.closed
        },
        navigate: (url) => {
          w.location.href = url
        },
        focus: () => w.focus(),
        close: () => w.close(),
      }
    },
    listen(handler) {
      const on = (e: MessageEvent) => handler({origin: e.origin, data: e.data})
      window.addEventListener('message', on)
      return () => window.removeEventListener('message', on)
    },
    randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
    sha256: async (text) =>
      new Uint8Array(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)),
      ),
  }
}

export type StudioSignIn = {
  /** The server's API root, and the site: what the relay connects to. */
  readonly endpoint: string
  readonly site: string
  /** The session, or undefined when signed out or expired. */
  session(): string | undefined
  person(): StudioPerson | undefined
  /**
   * Opens the sign-in popup. Call it from a click handler, with nothing
   * awaited before it, or browsers block the popup.
   */
  start(): Promise<SignInResult>
  /** Closes a popup that's still open; `start()` then resolves `cancelled`. */
  cancel(): void
  /** Forgets the session here and asks the server to end it. */
  signOut(): Promise<void>
  /** The server refused the session: forget it, without telling the server. */
  expire(): void
  onChange(cb: () => void): () => void
}

export function createStudioSignIn(opts: StudioSignInOptions): StudioSignIn {
  const endpoint = opts.endpoint.replace(/\/+$/, '')
  const serverOrigin = new URL(endpoint).origin
  const site = encodeURIComponent(opts.site)
  const doFetch: typeof fetch =
    opts.fetch ?? ((input, init) => globalThis.fetch(input, init))
  const now = opts.now ?? Date.now
  const graceMs = opts.closedGraceMs ?? 1500
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((cb) => cb())

  let current = readStored(opts.storageId)
  let attempt: {result: Promise<SignInResult>; cancel: () => void} | undefined

  function live(): StoredSession | undefined {
    if (current && Date.parse(current.expiresAt) <= now()) {
      current = undefined
      writeStored(opts.storageId, undefined)
      emit()
    }
    return current
  }

  function forget() {
    const had = current !== undefined
    current = undefined
    writeStored(opts.storageId, undefined)
    if (had) emit()
  }

  async function exchange(
    code: string,
    codeVerifier: string,
  ): Promise<SignInResult> {
    let res: Response
    try {
      const body: StudioSessionRequest = {code, codeVerifier}
      res = await doFetch(`${endpoint}/sites/${site}/session`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify(body),
      })
    } catch {
      return fail('failed')
    }
    if (res.status === 403) return fail('no-access')
    let json: Partial<StudioSessionResponse> | undefined
    try {
      json = (await res.json()) as Partial<StudioSessionResponse>
    } catch {
      return fail('failed')
    }
    const p = json?.person
    if (
      !res.ok ||
      json?.ok !== true ||
      !isText(json.session) ||
      !json.session.startsWith(STUDIO_SESSION_PREFIX) ||
      !isText(json.expiresAt) ||
      Number.isNaN(Date.parse(json.expiresAt)) ||
      !p ||
      !isText(p.id) ||
      typeof p.name !== 'string' ||
      typeof p.email !== 'string'
    )
      return fail('failed')
    const person = {id: p.id, name: p.name, email: p.email}
    current = {session: json.session, expiresAt: json.expiresAt, person}
    writeStored(opts.storageId, current)
    emit()
    return {ok: true, person}
  }

  function run(): {result: Promise<SignInResult>; cancel: () => void} {
    const env = opts.env ?? browserSignInEnv()
    // Opened first and synchronously: this is what the click allows.
    const popup = env.open()
    if (!popup) return {result: Promise.resolve(fail('blocked')), cancel() {}}

    let finish!: (r: SignInResult) => void
    const result = new Promise<SignInResult>((resolve) => (finish = resolve))
    const state = base64url(env.randomBytes(16))
    const verifier = base64url(env.randomBytes(32))
    let done = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let closedAt: number | undefined
    let stopListening = () => {}

    const settle = (r: SignInResult) => {
      if (done) return
      done = true
      if (timer !== undefined) clearTimeout(timer)
      stopListening()
      try {
        popup.close()
      } catch {
        // Already gone.
      }
      finish(r)
    }

    // Only the server's own page can hand over a code, and only for this
    // attempt. Anything else is the host page's business: ignore it.
    const accept = (origin: string, data: unknown) => {
      if (done || origin !== serverOrigin) return
      const m = data as {
        type?: unknown
        state?: unknown
        ok?: unknown
        code?: unknown
        error?: unknown
      } | null
      if (
        typeof m !== 'object' ||
        m === null ||
        m.type !== STUDIO_SIGN_IN_MESSAGE ||
        m.state !== state
      )
        return
      if (m.ok === true && isText(m.code)) {
        done = true
        if (timer !== undefined) clearTimeout(timer)
        stopListening()
        try {
          popup.close()
        } catch {
          // Already gone.
        }
        void exchange(m.code, verifier).then(finish)
        return
      }
      settle(
        fail(
          m.error === 'cancelled' || m.error === 'no-access'
            ? m.error
            : 'failed',
        ),
      )
    }
    stopListening = env.listen((e) => accept(e.origin, e.data))

    const watch = () => {
      if (done) return
      if (popup.closed) {
        closedAt ??= now()
        if (now() - closedAt >= graceMs) return settle(fail('cancelled'))
      }
      timer = setTimeout(watch, POLL_MS)
    }
    timer = setTimeout(watch, POLL_MS)

    void (async () => {
      try {
        const challenge = base64url(await env.sha256(verifier))
        if (done) return
        const url = new URL(`${endpoint}/sites/${site}/sign-in`)
        url.searchParams.set('origin', env.origin)
        url.searchParams.set('state', state)
        url.searchParams.set('code_challenge', challenge)
        popup.navigate(url.toString())
      } catch {
        settle(fail('failed'))
      }
    })()

    return {result, cancel: () => settle(fail('cancelled'))}
  }

  return {
    endpoint,
    site: opts.site,
    session: () => live()?.session,
    person: () => live()?.person,
    start() {
      if (attempt) return attempt.result
      const a = run()
      attempt = a
      void a.result.finally(() => {
        if (attempt === a) attempt = undefined
      })
      return a.result
    },
    cancel: () => attempt?.cancel(),
    async signOut() {
      const session = live()?.session
      forget()
      if (!session) return
      try {
        await doFetch(`${endpoint}/sites/${site}/session`, {
          method: 'DELETE',
          headers: {authorization: `Bearer ${session}`},
        })
      } catch {
        // Signed out here either way; the session ends on its own.
      }
    },
    expire: forget,
    onChange(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
  }
}
