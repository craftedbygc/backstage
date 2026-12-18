import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

/** File `backstage dev --token` keeps its token in. */
export const ENV_FILE = '.env.local'

/**
 * Key the token is saved under. `VITE_` because Vite (and the frameworks built
 * on it) only expose variables with that prefix to the page; `--env-key`
 * picks another, e.g. `NEXT_PUBLIC_BACKSTAGE_DEV_TOKEN`.
 */
export const DEFAULT_TOKEN_ENV_KEY = 'VITE_BACKSTAGE_DEV_TOKEN'

const lineFor = (key: string) =>
  new RegExp(`^[ \\t]*(?:export[ \\t]+)?${escape(key)}[ \\t]*=(.*)$`, 'm')

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The value of `key` in a dotenv file's contents, unquoted. */
export function readEnvValue(content: string, key: string): string | undefined {
  const match = lineFor(key).exec(content)
  if (!match) return undefined
  let value = match[1].trim()
  const quoted = /^(['"])(.*)\1$/.exec(value)
  if (quoted) value = quoted[2]
  else value = value.replace(/[ \t]+#.*$/, '')
  return value || undefined
}

/** Sets `key` in a dotenv file's contents, replacing its line or appending one. */
export function setEnvValue(content: string, key: string, value: string) {
  const line = `${key}=${value}`
  const pattern = lineFor(key)
  if (pattern.test(content)) return content.replace(pattern, () => line)
  const eol = content.includes('\r\n') ? '\r\n' : '\n'
  const sep = content === '' || content.endsWith('\n') ? '' : eol
  return `${content}${sep}${line}${eol}`
}

export function generateToken(): string {
  return crypto.randomBytes(24).toString('hex')
}

/**
 * Returns the token saved in `dir/.env.local` under `key`, generating and
 * saving one if there's none, so it stays the same across restarts.
 */
export function ensureEnvToken(opts: {dir: string; key: string}): {
  token: string
  file: string
  created: boolean
} {
  const file = path.join(opts.dir, ENV_FILE)
  const content = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  const existing = readEnvValue(content, opts.key)
  if (existing) return {token: existing, file, created: false}
  const token = generateToken()
  fs.writeFileSync(file, setEnvValue(content, opts.key, token))
  return {token, file, created: true}
}
