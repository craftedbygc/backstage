import {ADMIN_KEY_PREFIX, SITE_KEY_PREFIX} from './protocol'
import {STUDIO_SESSION_PREFIX} from './studioAuthProtocol'

/**
 * Web Crypto. Global in Node 19+, Workers and Deno; `node.ts` installs it on
 * Node 18.
 */
function webCrypto(): Crypto {
  const c = (globalThis as {crypto?: Crypto}).crypto
  if (!c?.subtle || !c.getRandomValues) {
    throw new Error(
      'The versions server needs Web Crypto (globalThis.crypto). Use Node 18+ via `@unseenco/backstage-server/node`, or a runtime that has it.',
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

const b64url = (bytes: Uint8Array): string => {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromB64url = (text: string): Uint8Array => {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

/** AES-256-GCM key from the server's key secret (SHA-256 of it). */
async function aesKey(secret: string): Promise<CryptoKey> {
  const raw = await webCrypto().subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`backstage-versions key secret\n${secret}`),
  )
  return webCrypto().subtle.importKey('raw', raw, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
}

/**
 * Encrypts an access key so the admin page can show it again:
 * `v1.<iv>.<ciphertext>` (base64url). `keyId` is bound in as associated
 * data, so a stored value can't be moved to another key's record.
 */
export async function encryptKey(
  key: string,
  keyId: string,
  secret: string,
): Promise<string> {
  const iv = webCrypto().getRandomValues(new Uint8Array(12))
  const sealed = await webCrypto().subtle.encrypt(
    {name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(keyId)},
    await aesKey(secret),
    new TextEncoder().encode(key),
  )
  return `v1.${b64url(iv)}.${b64url(new Uint8Array(sealed))}`
}

/** Reverses {@link encryptKey}; throws if the secret or key id don't match. */
export async function decryptKey(
  sealed: string,
  keyId: string,
  secret: string,
): Promise<string> {
  const [version, iv, data] = sealed.split('.')
  if (version !== 'v1' || !iv || !data)
    throw new Error('Unknown encrypted key format')
  const plain = await webCrypto().subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: fromB64url(iv),
      additionalData: new TextEncoder().encode(keyId),
    },
    await aesKey(secret),
    fromB64url(data),
  )
  return new TextDecoder().decode(plain)
}

/** `byteLength` random bytes as base64url, for codes, secrets and nonces. */
export function randomToken(byteLength = 32): string {
  return b64url(webCrypto().getRandomValues(new Uint8Array(byteLength)))
}

/** SHA-256 of `text` as base64url: the PKCE `S256` challenge of a verifier. */
export async function sha256Base64Url(text: string): Promise<string> {
  return b64url(
    new Uint8Array(
      await webCrypto().subtle.digest(
        'SHA-256',
        new TextEncoder().encode(text),
      ),
    ),
  )
}

/** A Studio session token and the id that names it. Only the secret's hash is stored. */
export function generateSessionToken(): {
  id: string
  secret: string
  token: string
} {
  const id = randomBase32(10).toLowerCase()
  const secret = randomBase32(32).toLowerCase()
  return {id, secret, token: `${STUDIO_SESSION_PREFIX}${id}_${secret}`}
}

/** Splits `bs_user_<id>_<secret>`; `undefined` if it isn't one. */
export function parseSessionToken(
  token: string,
): {id: string; secret: string} | undefined {
  const m = /^bs_user_([0-9a-z]{10})_([0-9a-z]{32})$/.exec(token)
  return m ? {id: m[1], secret: m[2]} : undefined
}

/** A Backstage person id. */
export function generatePersonId(): string {
  return `p_${randomBase32(16).toLowerCase()}`
}
