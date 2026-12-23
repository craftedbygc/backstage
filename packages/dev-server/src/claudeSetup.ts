// What a dev server with MCP on says about Claude Code when it starts: nothing
// when it's set up, a question in a terminal, and otherwise what to run.

import {execFileSync} from 'child_process'
import fs from 'fs'
import path from 'path'
import {DEV_SERVER_DATA_DIR, ensureDataDir} from './backups'
import {
  addToClaudeCode,
  claudeSetupCommands,
  hasClaudeCommand,
  parseMcpUrl,
  readClaudeSetup,
  whoAnswersAt,
} from './claudeCode'
import type {ClaudeSetup} from './claudeCode'
import type {DevServerMcpInfo} from './handler'
import {CLAUDE_MCP_NAME, MCP_TOKEN_FILE} from './mcpToken'
import {
  DEV_SERVER_BASE_PATH,
  DEV_SERVER_CONFIG_FILE,
  DEV_SERVER_DEFAULT_PORT,
} from './protocol'

export const DEFAULT_MCP_URL = `http://127.0.0.1:${DEV_SERVER_DEFAULT_PORT}${DEV_SERVER_BASE_PATH}/mcp`

/** Holds the questions the person said no to, one per line. */
const DECLINED_FILE = 'mcp-declined'

const NEW_SESSION = 'Start a new Claude Code session to use it.'

/** The part of a terminal a question needs. */
export type Terminal = {
  write(text: string): void
  /** Calls back with each line typed. Returns a stop function. */
  onLine(listener: (line: string) => void): () => void
}

/**
 * Whether this process may read its terminal. On macOS and Linux, one started
 * with `&` is suspended when it tries.
 */
export function inForeground(
  processState = () =>
    execFileSync('ps', ['-o', 'stat=', '-p', String(process.pid)], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000,
    }),
  platform: string = process.platform,
): boolean {
  if (platform === 'win32') return true
  try {
    // `ps` marks the foreground process group with a plus.
    return processState().includes('+')
  } catch {
    return false
  }
}

/** The terminal the server runs in, when someone can answer in it. */
function interactiveTerminal(): Terminal | undefined {
  const {stdin, stdout} = process
  if (!stdin.isTTY || !stdout.isTTY || process.env.CI) return undefined
  if (!inForeground()) return undefined
  return {
    write: (text) => void stdout.write(text),
    // Not `readline`: closing it pauses stdin, which would switch off Vite's
    // own shortcuts.
    onLine(listener) {
      const onData = (data: Buffer | string) => {
        for (const line of String(data).split(/\r?\n/)) {
          if (line) listener(line)
        }
      }
      stdin.on('data', onData)
      stdin.resume()
      return () => {
        stdin.off('data', onData)
        if (stdin.listenerCount('data') === 0) stdin.pause()
      }
    },
  }
}

/** Why Claude Code can't use this server yet, and what else would fix it. */
async function explain(setup: ClaudeSetup, url: string): Promise<string> {
  const others =
    setup.status === 'registered' ? '' : setup.otherNames.join(', ')
  const note = others
    ? `\n  Your own entry for this address (${others}) has an old token too. It’s left as it is: Backstage only changes ${CLAUDE_MCP_NAME}.`
    : ''
  return (await reasonFor(setup, url)) + note
}

async function reasonFor(setup: ClaudeSetup, url: string): Promise<string> {
  if (setup.status === 'token') {
    return 'Claude Code has an old token for this server, so it can’t connect.'
  }
  if (setup.status !== 'elsewhere') {
    return 'Claude Code can edit open Studio tabs over MCP, once you add this server to it.'
  }
  const port = (value: string) => new URL(value).port || '80'
  const intro = `Claude Code is set up for a Backstage server at ${setup.url}, but this one is at ${url}.`
  switch (await whoAnswersAt(setup.url)) {
    case 'backstage':
      return `${intro}\n  Another Backstage server is running there, and Claude edits its tabs, not this one’s.\n  Stop that one and restart this one on port ${port(setup.url)}, or switch Claude Code to this one.`
    case 'other':
      return `${intro}\n  Something else is running there. Switch Claude Code to this server.`
    default:
      return `${intro}\n  Nothing is running there. Restart this server on port ${port(setup.url)}, or switch Claude Code to this one.`
  }
}

/** The token file's folder's folder, when the token is a saved one. */
function projectDirOf(mcp: DevServerMcpInfo): string | undefined {
  return mcp.tokenFile && path.basename(mcp.tokenFile) === MCP_TOKEN_FILE
    ? path.dirname(path.dirname(mcp.tokenFile))
    : undefined
}

/**
 * Names the config in full: the person's shell needn't be in the server's
 * folder (`yarn workspace app dev`), and the token is next to the config.
 */
function shortCommand(url: string, projectDir: string): string {
  // Forward slashes, as Git Bash drops backslashes.
  const config = path
    .join(projectDir, DEV_SERVER_CONFIG_FILE)
    .split(path.sep)
    .join('/')
  const quoted = /^[\w@:.,/+-]+$/.test(config) ? config : `"${config}"`
  return `npx backstage mcp add --config ${quoted}${
    url === DEFAULT_MCP_URL ? '' : ` --url ${url}`
  }`
}

function readDeclined(file: string | undefined): string[] {
  try {
    return file ? fs.readFileSync(file, 'utf8').split('\n') : []
  } catch {
    return []
  }
}

/**
 * Says what's needed for Claude Code to use the MCP endpoint at `url`, and in a
 * terminal offers to do it. Returns a function that takes the question back,
 * for when the server stops.
 */
export function announceClaudeSetup(options: {
  mcp: DevServerMcpInfo
  /** The endpoint, as Claude Code will call it. */
  url: string
  /** The project's folder. */
  dir: string
  log?: (message: string) => void
  env?: NodeJS.ProcessEnv
  terminal?: Terminal
}): {done: Promise<void>; cancel(): void} {
  const {mcp, url, env = process.env} = options
  const projectDir = projectDirOf(mcp)
  // Where `backstage mcp add` adds it too.
  const dir = projectDir ?? options.dir
  const log = options.log ?? ((message: string) => console.log(message))
  const {token} = mcp
  let cancelled = false
  let stopListening: (() => void) | undefined

  const run = async () => {
    const setup = readClaudeSetup({dir, url, token, env})
    if (setup.status === 'registered') return

    const declinedFile =
      projectDir && path.join(projectDir, DEV_SERVER_DATA_DIR, DECLINED_FILE)
    const question =
      setup.status === 'elsewhere'
        ? `elsewhere ${setup.url} ${url}`
        : setup.status
    if (readDeclined(declinedFile).includes(question)) return

    const reason = `\n  Backstage: ${await explain(setup, url)}`
    if (cancelled) return

    if (url.startsWith('https:')) {
      // Not offered: with a usual local certificate it would only fail.
      log(
        `${reason}\n  This server uses HTTPS, and Claude Code only connects if it trusts the certificate. With a self-signed or mkcert one, set NODE_EXTRA_CA_CERTS to the certificate authority’s file where you start Claude Code. Then run:\n    ${(projectDir
          ? [shortCommand(url, projectDir)]
          : claudeSetupCommands(setup, url, token)
        ).join('\n    ')}\n`,
      )
      return
    }

    const canRun = hasClaudeCommand(env)
    const terminal = options.terminal ?? interactiveTerminal()
    if (!canRun || !terminal) {
      // The short command reads the saved token; another one it can't know.
      const commands =
        canRun && projectDir
          ? [shortCommand(url, projectDir)]
          : claudeSetupCommands(setup, url, token)
      log(`${reason}\n  Run:\n    ${commands.join('\n    ')}\n`)
      return
    }

    const ask =
      setup.status === 'missing'
        ? 'Add it to Claude Code now?'
        : 'Update Claude Code now?'
    log(reason)
    terminal.write(`  ${ask} (y/n, then Enter) `)
    const yes = await new Promise<boolean | undefined>((resolve) => {
      const stop = terminal.onLine((line) => {
        const answer = line.trim().toLowerCase()
        // Anything else may be meant for the dev server, e.g. Vite's shortcuts.
        if (/^(y|yes|n|no)$/.test(answer)) resolve(answer.startsWith('y'))
      })
      stopListening = () => {
        stop()
        resolve(undefined)
      }
    })
    stopListening?.()
    if (yes === undefined) return
    if (!yes) {
      // With a token from elsewhere there's no folder of ours to note it in.
      if (projectDir && declinedFile) {
        ensureDataDir(projectDir)
        fs.appendFileSync(declinedFile, `${question}\n`)
        log(
          `  Won’t ask again. To do it later, run:\n    ${shortCommand(url, projectDir)}\n`,
        )
      }
      return
    }
    const added = await addToClaudeCode({dir, url, token, env})
    log(
      added.ok
        ? `  Done. ${NEW_SESSION}\n`
        : `  That didn’t work: ${added.message}\n  Run it yourself:\n    ${claudeSetupCommands(
            readClaudeSetup({dir, url, token, env}),
            url,
            token,
          ).join('\n    ')}\n`,
    )
  }

  return {
    done: run().catch((e) => {
      log(`  Backstage: couldn’t check Claude Code: ${(e as Error).message}`)
    }),
    cancel() {
      cancelled = true
      stopListening?.()
    },
  }
}

/** `backstage mcp add`: running it is the person's yes. */
export async function runMcpAdd(options: {
  dir: string
  url: string
  token: string | undefined
  env?: NodeJS.ProcessEnv
}): Promise<{exitCode: number; output: string[]}> {
  const {dir, token, env = process.env} = options
  const url = parseMcpUrl(options.url)
  if (!url) {
    return {
      exitCode: 1,
      output: [
        `backstage mcp: --url must be the dev server's MCP address, such as ${DEFAULT_MCP_URL}`,
      ],
    }
  }
  if (!token) {
    return {
      exitCode: 1,
      output: [
        'backstage mcp: no MCP token here yet. Start the dev server with MCP on first (`mcp: true`, or `backstage dev --mcp`), then run the command it prints.',
      ],
    }
  }
  const setup = readClaudeSetup({dir, url, token, env})
  if (setup.status === 'registered') {
    return {exitCode: 0, output: [`Claude Code already has ${url}.`]}
  }
  const added = await addToClaudeCode({dir, url, token, env})
  if (added.ok) {
    return {
      exitCode: 0,
      output: [`Added ${url} to Claude Code. ${NEW_SESSION}`],
    }
  }
  return {
    exitCode: 1,
    output: [
      `backstage mcp: ${added.message}`,
      'Run it yourself:',
      ...claudeSetupCommands(
        readClaudeSetup({dir, url, token, env}),
        url,
        token,
      ).map((command) => `  ${command}`),
    ],
  }
}
