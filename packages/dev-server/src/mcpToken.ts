import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import {DEV_SERVER_DATA_DIR, ensureDataDir} from './backups'

/** Environment variable that overrides the saved MCP token. */
export const MCP_TOKEN_ENV = 'BACKSTAGE_MCP_TOKEN'

export const MCP_TOKEN_FILE = 'mcp-token'

/** What the local endpoint is called in Claude Code. */
export const CLAUDE_MCP_NAME = 'backstage-local'

/**
 * The token Claude must send to `/__backstage/mcp`. Kept in
 * `.backstage/mcp-token` next to the config file so it stays the same across
 * restarts (Claude's MCP config holds it), in the dev server's own folder, whose
 * `.gitignore` keeps it out of commits. It never goes to the page: Studio's bridge doesn't use
 * it, and no bundler exposes files in `.backstage/`.
 */
export function ensureMcpToken(dir: string): {
  token: string
  file: string
  created: boolean
} {
  const fromEnv = process.env[MCP_TOKEN_ENV]
  const folder = path.join(dir, DEV_SERVER_DATA_DIR)
  const file = path.join(folder, MCP_TOKEN_FILE)
  if (fromEnv)
    return {token: fromEnv, file: `$${MCP_TOKEN_ENV}`, created: false}

  const existing = readMcpToken(dir)
  if (existing) {
    ensureIgnored(folder)
    return {token: existing, file, created: false}
  }

  const token = crypto.randomBytes(24).toString('hex')
  ensureDataDir(dir)
  ensureIgnored(folder)
  fs.writeFileSync(file, token + '\n', {mode: 0o600})
  return {token, file, created: true}
}

/** The token `ensureMcpToken` would return, or undefined when there's none yet. */
export function readMcpToken(dir: string): string | undefined {
  if (process.env[MCP_TOKEN_ENV]) return process.env[MCP_TOKEN_ENV]
  try {
    const saved = fs
      .readFileSync(path.join(dir, DEV_SERVER_DATA_DIR, MCP_TOKEN_FILE), 'utf8')
      .trim()
    return /^[0-9a-f]{32,}$/i.test(saved) ? saved : undefined
  } catch {
    return undefined
  }
}

/** Makes sure an older `.backstage/.gitignore` also ignores the token. */
function ensureIgnored(folder: string) {
  const ignore = path.join(folder, '.gitignore')
  let content = ''
  try {
    content = fs.readFileSync(ignore, 'utf8')
  } catch {
    // None yet.
  }
  const lines = content.split(/\r?\n/).map((l) => l.trim())
  if (lines.includes(MCP_TOKEN_FILE) || lines.includes('*')) return
  const sep = content === '' || content.endsWith('\n') ? '' : '\n'
  fs.writeFileSync(ignore, `${content}${sep}${MCP_TOKEN_FILE}\n`)
}

/** The command that adds this dev server to Claude Code. */
export function claudeMcpAddCommand(mcpUrl: string, token: string): string {
  return `claude mcp add --transport http ${CLAUDE_MCP_NAME} ${mcpUrl} --header "Authorization: Bearer ${token}"`
}
