// Reads and changes how the dev server's MCP endpoint is set up in Claude Code.
// Reading is plain file reading, so it costs nothing at startup. Changing goes
// through the `claude` command, which owns the file and locks it.

import {execFile} from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {findOnPath, launchable} from './openInEditor'
import {CLAUDE_MCP_NAME, claudeMcpAddCommand} from './mcpToken'
import {DEV_SERVER_BASE_PATH, DEV_SERVER_REQUEST_HEADER} from './protocol'

type Env = NodeJS.ProcessEnv

/** Where a server is registered, strongest first: an earlier one hides later ones. */
const SCOPES = ['local', 'project', 'user'] as const
type Scope = (typeof SCOPES)[number]

type Server = Record<string, any>
type Entry = {
  name: string
  scope: Scope
  url: string
  token?: string
}

type Unfinished = {
  /**
   * The local `backstage-local` entry that adding this server replaces, as it's
   * written in Claude Code's file. Holds a token: never print it.
   */
  replaces?: Server
  /**
   * Entries the person named themselves that have this address and an old token.
   * They're left alone.
   */
  otherNames: string[]
}

export type ClaudeSetup =
  /** Claude Code has this server, with the right token. */
  | {status: 'registered'}
  | ({status: 'missing'} & Unfinished)
  /** It has this address, but its token is an old one. */
  | ({status: 'token'} & Unfinished)
  /** It has a Backstage server at another address. */
  | ({status: 'elsewhere'; url: string} & Unfinished)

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

const projectKey = (dir: string) => dir.replace(/\\/g, '/').replace(/\/$/, '')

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
function readEntries(dir: string, env: Env): {all: Entry[]; own?: Server} {
  const config = readJson(claudeConfigFile(env))
  const projects: Record<string, {mcpServers?: Server}> = config?.projects ?? {}
  const key = projectKey(claudeProjectDir(dir))
  const exact = projects[key]
  // Claude Code keeps `e:/x` and `E:/x` apart, and uses the one its terminal
  // has. Only the exact one is what `claude` changes from here.
  const project =
    exact ??
    (process.platform === 'win32'
      ? Object.entries(projects).find(
          ([other]) => other.toLowerCase() === key.toLowerCase(),
        )?.[1]
      : undefined)
  const shared = parents(dir)
    .map((folder) => path.join(folder, '.mcp.json'))
    .find((file) => fs.existsSync(file))
  return {
    all: [
      ...entriesOf(project?.mcpServers, 'local', env),
      ...entriesOf(shared && readJson(shared)?.mcpServers, 'project', env),
      ...entriesOf(config?.mcpServers, 'user', env),
    ],
    own: exact?.mcpServers?.[CLAUDE_MCP_NAME],
  }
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

/**
 * The MCP address someone typed, with the path filled in when there's none, or
 * undefined when it can't be one.
 */
export function parseMcpUrl(value: string): string | undefined {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return undefined
  }
  if (!/^https?:$/.test(url.protocol) || !url.hostname) return undefined
  const pathname =
    url.pathname === '/' ? `${DEV_SERVER_BASE_PATH}/mcp` : url.pathname
  return /\/mcp\/?$/.test(pathname) ? url.origin + pathname : undefined
}

/** How Claude Code is set up for the MCP endpoint at `url`, from `dir`. */
export function readClaudeSetup(options: {
  dir: string
  url: string
  token: string
  env?: Env
}): ClaudeSetup {
  const {dir, url, token, env = process.env} = options
  const {all, own} = readEntries(dir, env)
  const effective = all.filter(
    (entry, i) => all.findIndex((other) => other.name === entry.name) === i,
  )
  const address = normaliseUrl(url)
  const here = effective.filter(
    (entry) => address !== undefined && normaliseUrl(entry.url) === address,
  )
  // A variable that isn't set here may be where Claude Code runs: trust it.
  if (here.some(({token: t}) => t === token || t?.includes('${'))) {
    return {status: 'registered'}
  }

  // Adding is always local: that hides a shared or user entry of the same name
  // without changing it. Only a local one is in the way.
  const unfinished: Unfinished = {
    ...(own ? {replaces: own} : {}),
    otherNames: here
      .map((entry) => entry.name)
      .filter((name) => name !== CLAUDE_MCP_NAME),
  }
  const named = effective.find((entry) => entry.name === CLAUDE_MCP_NAME)
  const elsewhere =
    named && !here.includes(named) ? normaliseUrl(named.url) : undefined
  if (elsewhere) return {status: 'elsewhere', url: elsewhere, ...unfinished}
  return {status: here.length > 0 ? 'token' : 'missing', ...unfinished}
}

/** The commands that set Claude Code up for the endpoint at `url`, to print. */
export function claudeSetupCommands(
  setup: ClaudeSetup,
  url: string,
  token: string,
): string[] {
  return [
    ...(setup.status !== 'registered' && setup.replaces
      ? [`claude mcp remove ${CLAUDE_MCP_NAME} --scope local`]
      : []),
    claudeMcpAddCommand(url, token),
  ]
}

export const hasClaudeCommand = (env: Env = process.env): boolean =>
  findOnPath('claude', env) !== undefined

/**
 * Gets a `claude` command ready to run. Throws when it can't be run at all, so
 * that shows before anything is changed.
 */
function prepareClaude(
  args: string[],
  dir: string,
  env: Env,
): () => Promise<void> {
  const command = findOnPath('claude', env)
  if (!command) throw new Error('The `claude` command isn’t on your PATH.')
  let run: ReturnType<typeof launchable>
  try {
    run = launchable(command, args)
  } catch {
    // Its own message repeats the argument, which may hold a token.
    throw new Error(
      'The entry has characters that can’t be passed to `claude` safely.',
    )
  }
  return () =>
    new Promise((resolve, reject) => {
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

const addArgs = (url: string, headers: [name: string, value: string][]) => [
  ...['mcp', 'add', '--scope', 'local', '--transport', 'http'],
  ...[CLAUDE_MCP_NAME, url],
  ...headers.flatMap(([name, value]) => ['--header', `${name}: ${value}`]),
]

/** Arguments that put an entry back as it was. */
function restoreArgs(server: Server): string[] {
  const {type, url, headers = {}, ...rest} = server
  // JSON holds quotes, which a batch file (`claude.cmd`) can't be given.
  return type === 'http' && Object.keys(rest).length === 0
    ? addArgs(url, Object.entries<string>(headers))
    : [
        ...['mcp', 'add-json', '--scope', 'local'],
        ...[CLAUDE_MCP_NAME, JSON.stringify(server)],
      ]
}

/** Takes secrets out of text, also as they look inside JSON or a URL. */
function redact(text: string, secrets: string[]): string {
  const forms = secrets
    .flatMap((secret) => [
      secret,
      JSON.stringify(secret).slice(1, -1),
      encodeURIComponent(secret),
    ])
    .filter((form) => form !== '')
    // The longest first, or part of one would be left behind.
    .sort((a, b) => b.length - a.length)
  return forms.reduce((out, form) => out.split(form).join('<token>'), text)
}

/**
 * Registers the endpoint at `url` with Claude Code, replacing an out-of-date
 * local `backstage-local` entry, which is put back if that fails. Only call it
 * once the person has agreed: it changes their own Claude Code configuration.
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
  const old = setup.replaces
  const oldHeaders = Object.values<unknown>(old?.headers ?? {}).map(String)
  const fail = (e: unknown, more = '') => ({
    ok: false as const,
    message:
      redact((e as Error).message, [
        token,
        ...oldHeaders,
        ...oldHeaders.map((value) => value.replace(/^Bearer\s+/i, '')),
      ]) + more,
  })

  let add: () => Promise<void>
  let remove: (() => Promise<void>) | undefined
  let restore: (() => Promise<void>) | undefined
  try {
    add = prepareClaude(
      addArgs(url, [['Authorization', `Bearer ${token}`]]),
      dir,
      env,
    )
    if (old) {
      restore = prepareClaude(restoreArgs(old), dir, env)
      remove = prepareClaude(
        ['mcp', 'remove', CLAUDE_MCP_NAME, '--scope', 'local'],
        dir,
        env,
      )
    }
  } catch (e) {
    return fail(e)
  }

  try {
    await remove?.()
    await add()
  } catch (e) {
    // Read again: what failed may still have left an entry in place.
    if (!restore || readEntries(dir, env).own) return fail(e)
    try {
      await restore()
      return fail(e, '\n  Your old entry is back as it was.')
    } catch {
      return fail(e, '\n  The old entry is gone, and couldn’t be put back.')
    }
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
  } catch (e) {
    // Its certificate isn't trusted, so there is one.
    const code: string = (e as any)?.cause?.code ?? ''
    return /CERT|SIGNATURE/.test(code) ? 'other' : 'nothing'
  }
}
