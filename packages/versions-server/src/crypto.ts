import {ADMIN_KEY_PREFIX, SITE_KEY_PREFIX} from './protocol'

/**
 * Web Crypto. Global in Node 19+, Workers and Deno; `node.ts` installs it on
 * Node 18.
 */
function webCrypto(): Crypto {
  const c = (globalThis as {crypto?: Crypto}).crypto
  if (!c?.subtle || !c.getRandomValues) {
    throw new Error(
      'The versions server needs Web Crypto (globalThis.crypto). Use Node 18+ via `@unseenco/backstage-versions-server/node`, or a runtime that has it.',
    )
  }
  return c
}

// Crockford base32: no I, L, O, U. Lowercased for keys, uppercase in ULIDs.
const BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

function randomBase32(length: number): string {
  const bytes = webCrypto().getRandomValues(new Uint8Array(length))
  let out = ''
  for (let i = 0; i < length; i++) out += BASE32[bytes[i] & 31]
  return out
}

let lastTime = -1
let lastRandom: number[] = []

/**
 * A ULID: 10 characters of millisecond time, then 16 random ones. Ids made
 * in the same millisecond by this process still sort in creation order.
 */
export function ulid(now: number = Date.now()): string {
  let random: number[]
  if (now <= lastTime) {
    now = lastTime
    random = lastRandom.slice()
    // Increment the random part as a base32 number.
    let i = random.length - 1
    while (i >= 0 && random[i] === 31) random[i--] = 0
    if (i >= 0) random[i]++
  } else {
    const bytes = webCrypto().getRandomValues(new Uint8Array(16))
    random = Array.from(bytes, (b) => b & 31)
  }
  lastTime = now
  lastRandom = random

  let time = ''
  let t = now
  for (let i = 0; i < 10; i++) {
    time = BASE32[t % 32] + time
    t = Math.floor(t / 32)
  }
  return time + random.map((d) => BASE32[d]).join('')
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await webCrypto().subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  )
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}

export type KeyKind = 'site' | 'admin'

/** A new key and the id that names it. Only the key's hash is stored. */
export function generateKey(kind: KeyKind): {id: string; key: string} {
  const id = randomBase32(10).toLowerCase()
  const secret = randomBase32(32).toLowerCase()
  const prefix = kind === 'site' ? SITE_KEY_PREFIX : ADMIN_KEY_PREFIX
  return {id, key: `${prefix}${id}_${secret}`}
}

/** The kind of a key, from its prefix; `undefined` if it isn't one. */
export function keyKind(key: string): KeyKind | undefined {
  if (!/^bs_(site|admin)_[0-9a-z]{10}_[0-9a-z]{32}$/.test(key)) return undefined
  return key.startsWith(SITE_KEY_PREFIX) ? 'site' : 'admin'
}

/** Compares in time that doesn't depend on where the strings differ. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
