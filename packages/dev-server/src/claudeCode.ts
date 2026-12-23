// Reads and changes how the dev server's MCP endpoint is set up in Claude Code.
// Reading is plain file reading, so it costs nothing at startup. Changing goes
// through the `claude` command, which owns the file and locks it.

import {execFile} from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {findOnPath, launchable} from './openInEditor'
import {CLAUDE_MCP_NAME, claudeMcpAddCommand} from './mcpToken'
import {DEV_SERVER_REQUEST_HEADER} from './protocol'

type Env = NodeJS.ProcessEnv

/** Where a server is registered, strongest first: an earlier one hides later ones. */
const SCOPES = ['local', 'project', 'user'] as const
type Scope = (typeof SCOPES)[number]

type Entry = {name: string; scope: Scope; url: string; token?: string}

export type ClaudeSetup =
  /** Claude Code has this server, with the right token. */
  | {status: 'registered'}
  | {status: 'missing'; staleLocal: string[]}
  /** It has this address, but its token is an old one. */
  | {status: 'token'; staleLocal: string[]}
  /** It has a Backstage server at another address. */
  | {status: 'elsewhere'; url: string; staleLocal: string[]}

function readJson(file: string): any {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

/** `~/.claude.json`, or the one in `CLAUDE_CONFIG_DIR`. */
function claudeConfigFile(env: Env): string {
  return path.join(env.CLAUDE_CONFIG_DIR || os.homedir(), '.claude.json')
}

function parents(dir: string): string[] {
  const all = [path.resolve(dir)]
  for (;;) {
    const parent = path.dirname(all[all.length - 1])
    if (parent === all[all.length - 1]) return all
    all.push(parent)
  }
}

/**
 * The folder Claude Code keeps a project's local servers under: the git
 * repository's root (the main checkout's, in a worktree), or `dir` itself
 * outside a repository.
 */
export function claudeProjectDir(dir: string): string {
  for (const folder of parents(dir)) {
    const dotGit = path.join(folder, '.git')
    let stat: fs.Stats
    try {
      stat = fs.statSync(dotGit)
    } catch {
      continue
    }
    if (stat.isDirectory()) return folder
    // A worktree's `.git` is a file that names its folder in the main `.git`.
    try {
      const gitDir = path.resolve(
        folder,
        fs
          .readFileSync(dotGit, 'utf8')
          .replace(/^gitdir:\s*/, '')
          .trim(),
      )
      const common = path.resolve(
        gitDir,
        fs.readFileSync(path.join(gitDir, 'commondir'), 'utf8').trim(),
      )
      if (path.basename(common) === '.git') return path.dirname(common)
    } catch {
      // A submodule: it has no `commondir`, and is its own repository.
    }
    return folder
  }
  return path.resolve(dir)
}

const sameKey = (dir: string) => {
  const key = dir.replace(/\\/g, '/').replace(/\/$/, '')
  return process.platform === 'win32' ? key.toLowerCase() : key
}

/** `${VAR}` and `${VAR:-default}`, as Claude Code expands them. */
function expand(value: string, env: Env): string {
  return value.replace(
    /\$\{(\w+)(?::-([^}]*))?\}/g,
    (all, name, fallback) => env[name] ?? fallback ?? all,
  )
}

function entriesOf(servers: unknown, scope: Scope, env: Env): Entry[] {
  if (!servers || typeof servers !== 'object') return []
  const entries: Entry[] = []
  for (const [name, server] of Object.entries(servers as Record<string, any>)) {
    if (typeof server?.url !== 'string') continue
    const header = Object.entries<unknown>(server.headers ?? {}).find(
      ([key]) => key.toLowerCase() === 'authorization',
    )?.[1]
    entries.push({
      name,
      scope,
      url: expand(server.url, env),
      token:
        typeof header === 'string'
          ? expand(header, env)
              .replace(/^Bearer\s+/i, '')
              .trim()
          : undefined,
    })
  }
  return entries
}

/** Every server with a URL that Claude Code would know about in `dir`. */
function readEntries(dir: string, env: Env): Entry[] {
  const config = readJson(claudeConfigFile(env))
  const key = sameKey(claudeProjectDir(dir))
  const project = Object.entries(config?.projects ?? {}).find(
    ([projectDir]) => sameKey(projectDir) === key,
  )?.[1] as {mcpServers?: unknown} | undefined
  const shared = parents(dir)
    .map((folder) => path.join(folder, '.mcp.json'))
    .find((file) => fs.existsSync(file))
  return [
    ...entriesOf(project?.mcpServers, 'local', env),
    ...entriesOf(shared && readJson(shared)?.mcpServers, 'project', env),
    ...entriesOf(config?.mcpServers, 'user', env),
  ]
}

const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])$/

/** An address without the parts that don't matter: how it spells "this machine". */
function normaliseUrl(value: string): string | undefined {
  try {
    const url = new URL(value)
    const host = LOOPBACK.test(url.hostname) ? 'localhost' : url.hostname
    const port = url.port && `:${url.port}`
    return `${url.protocol}//${host}${port}${url.pathname.replace(/\/$/, '')}`
  } catch {
    return undefined
  }
}

/** How Claude Code is set up for the MCP endpoint at `url`, from `dir`. */
export function readClaudeSetup(options: {
  dir: string
  url: string
  token: string
  env?: Env
}): ClaudeSetup {
  const {dir, url, token, env = process.env} = options
  const all = readEntries(dir, env)
  const effective = all.filter(
    (entry, i) => all.findIndex((other) => other.name === entry.name) === i,
  )
  const here = effective.filter(
    (entry) => normaliseUrl(entry.url) === normaliseUrl(url),
  )
  // A variable that isn't set here may be where Claude Code runs: trust it.
  if (here.some(({token: t}) => t === token || t?.includes('${'))) {
    return {status: 'registered'}
  }

  // `claude mcp add` refuses a name that's taken, and always adds locally here:
  // that hides a shared or user entry of the same name without changing it.
  const staleLocal = all
    .filter(
      (entry) =>
        entry.scope === 'local' &&
        (entry.name === CLAUDE_MCP_NAME || here.includes(entry)),
    )
    .map((entry) => entry.name)
  if (here.length > 0) return {status: 'token', staleLocal}
  const named = effective.find((entry) => entry.name === CLAUDE_MCP_NAME)
  const elsewhere = named && normaliseUrl(named.url)
  if (elsewhere) return {status: 'elsewhere', url: elsewhere, staleLocal}
  return {status: 'missing', staleLocal}
}

/** The commands that set Claude Code up for the endpoint at `url`, to print. */
export function claudeSetupCommands(
  setup: ClaudeSetup,
  url: string,
  token: string,
): string[] {
  const stale = setup.status === 'registered' ? [] : setup.staleLocal
  return [
    ...stale.map((name) => `claude mcp remove ${name} --scope local`),
    claudeMcpAddCommand(url, token),
  ]
}

export const hasClaudeCommand = (env: Env = process.env): boolean =>
  findOnPath('claude', env) !== undefined

function runClaude(args: string[], dir: string, env: Env): Promise<void> {
  return new Promise((resolve, reject) => {
    const command = findOnPath('claude', env)
    if (!command) {
      reject(new Error('The `claude` command isn’t on your PATH.'))
      return
    }
    const run = launchable(command, args)
    execFile(
      run.command,
      run.args,
      {...run.options, cwd: dir, env, timeout: 30_000, windowsHide: true},
      (error, _stdout, stderr) => {
        // Not `error.message`: it holds the whole command, token included.
        if (error) reject(new Error(stderr.trim() || '`claude` failed.'))
        else resolve()
      },
    )
  })
}

/**
 * Registers the endpoint at `url` with Claude Code, replacing an out-of-date
 * local entry. Only call it once the person has agreed: it changes their own
 * Claude Code configuration.
 */
export async function addToClaudeCode(options: {
  dir: string
  url: string
  token: string
  env?: Env
}): Promise<{ok: true} | {ok: false; message: string}> {
  const {dir, url, token, env = process.env} = options
  const setup = readClaudeSetup(options)
  if (setup.status === 'registered') return {ok: true}
  try {
    for (const name of setup.staleLocal) {
      await runClaude(['mcp', 'remove', name, '--scope', 'local'], dir, env)
    }
    await runClaude(
      [
        ...['mcp', 'add', '--scope', 'local', '--transport', 'http'],
        ...[CLAUDE_MCP_NAME, url],
        ...['--header', `Authorization: Bearer ${token}`],
      ],
      dir,
      env,
    )
  } catch (e) {
    const message = (e as Error).message.split(token).join('<token>')
    return {ok: false, message}
  }
  return readClaudeSetup(options).status === 'registered'
    ? {ok: true}
    : {ok: false, message: 'Claude Code didn’t keep the new entry.'}
}

/**
 * What answers at an MCP address on this machine. Only looks at loopback
 * addresses: the URL comes from a config file.
 */
export async function whoAnswersAt(
  mcpUrl: string,
): Promise<'backstage' | 'other' | 'nothing'> {
  let url: URL
  try {
    url = new URL(mcpUrl)
  } catch {
    return 'nothing'
  }
  if (!LOOPBACK.test(url.hostname)) return 'other'
  try {
    const res = await fetch(
      url.origin + url.pathname.replace(/\/mcp\/?$/, '/health'),
      {
        headers: {[DEV_SERVER_REQUEST_HEADER]: '1'},
        signal: AbortSignal.timeout(1000),
      },
    )
    const body = (await res.json().catch(() => undefined)) as
      {name?: string; ok?: boolean; error?: string} | undefined
    // One that needs a token says so in Backstage's own error format.
    return body?.name === 'backstage-dev-server' ||
      (body?.ok === false && body.error === 'forbidden')
      ? 'backstage'
      : 'other'
  } catch {
    return 'nothing'
  }
}
