import http from 'http'
import path from 'path'
import {DEV_SERVER_BASE_PATH, DEV_SERVER_DEFAULT_PORT} from './protocol'
import {loadConfig} from './config'
import {toNodeMiddleware} from './node'
import {createDevStateHandler} from './handler'
import {DEFAULT_TOKEN_ENV_KEY, ENV_FILE, ensureEnvToken} from './envFile'
import {DEFAULT_BACKUP_COUNT} from './backups'
import {agentsHint, findInstalledPackage, runAgents} from './agents'
import {runValidate} from './validateCommand'
import {runResolve} from './resolveCommand'
import {whoAnswersAt} from './claudeCode'
import {DEFAULT_MCP_URL, announceClaudeSetup, runMcpAdd} from './claudeSetup'
import {readMcpToken} from './mcpToken'

const HELP = `Usage: backstage <command> [options]

Commands:
  backstage dev     Run the dev server, so Studio can save project state files
  backstage agents  Point coding agents at the docs for the installed version:
                    adds a marked block to AGENTS.md (and @AGENTS.md to CLAUDE.md)
                    and installs the backstage-studio skill in .claude/skills/
  backstage validate [file...]
                    Check project state files against the state schema. With no
                    files, checks the projects in backstage.config.json
  backstage resolve [file...]
                    After a git merge: resolve the conflict in a state file's
                    revisionHistory. Changes nothing if animation data
                    conflicts too. With no files, as for validate
  backstage mcp add
                    Add the dev server's MCP endpoint to Claude Code (runs
                    claude mcp add), or update its address and token there

backstage agents options:
  --check           Exit non-zero if the block is missing or names another version
  --print           Print the block instead of writing files

backstage validate and resolve options:
  --config <file>   Config file (default: nearest backstage.config.json)

backstage mcp add options:
  --url <url>       The endpoint, as the dev server prints it
                    (default ${DEFAULT_MCP_URL})
  --config <file>   Config file (default: nearest backstage.config.json)

backstage dev options:
  --port <n>        Port to listen on (default ${DEV_SERVER_DEFAULT_PORT})
  --config <file>   Config file (default: nearest backstage.config.json)
  --origin <url>    Extra origin allowed to call the server (repeatable).
                    localhost, 127.0.0.1 and [::1] are always allowed.
  --token [value]   Require a token. Without a value, uses the one saved in
                    ${ENV_FILE} next to the config (creating it if needed),
                    for Studio to read. Or set BACKSTAGE_DEV_TOKEN.
  --env-key <name>  Key the token is saved under in ${ENV_FILE}
                    (default ${DEFAULT_TOKEN_ENV_KEY})
  --backups <n>     Earlier copies of each state file to keep in
                    .backstage/backups/ (default ${DEFAULT_BACKUP_COUNT}, 0 = off)
  --editor <cmd>    Editor for Studio's "Open in editor" (default: BACKSTAGE_EDITOR,
                    EDITOR, the editor running this terminal, or one on PATH)
  --mcp             Let Claude Code edit open Studio tabs over MCP. Offers to
                    add it to Claude Code if it isn't there; the token is kept
                    in .backstage/mcp-token next to the config
  -h, --help        Show this help
`

type Args = {
  command: string | undefined
  /** Positional arguments after the command. */
  files: string[]
  port: number
  config?: string
  origins: string[]
  token?: string
  /** `--token` without a value: keep the token in .env.local. */
  tokenFromEnvFile: boolean
  envKey: string
  backups: number
  editor?: string
  mcp: boolean
  url: string
  help: boolean
  check: boolean
  print: boolean
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    command: undefined,
    files: [],
    port: DEV_SERVER_DEFAULT_PORT,
    origins: [],
    token: process.env.BACKSTAGE_DEV_TOKEN || undefined,
    tokenFromEnvFile: false,
    envKey: DEFAULT_TOKEN_ENV_KEY,
    backups: DEFAULT_BACKUP_COUNT,
    help: false,
    check: false,
    print: false,
    mcp: false,
    url: DEFAULT_MCP_URL,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${arg} needs a value`)
      return v
    }
    if (arg === '-h' || arg === '--help') args.help = true
    else if (arg === '--check') args.check = true
    else if (arg === '--print') args.print = true
    else if (arg === '--mcp') args.mcp = true
    else if (arg === '--port') args.port = Number(value())
    else if (arg === '--url') args.url = value()
    else if (arg === '--config') args.config = value()
    else if (arg === '--origin') args.origins.push(value())
    else if (arg === '--token') {
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('-')) {
        args.tokenFromEnvFile = true
      } else {
        args.token = value()
      }
    } else if (arg === '--env-key') {
      args.envKey = value()
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(args.envKey)) {
        throw new Error('--env-key must be a variable name')
      }
    } else if (arg === '--editor') {
      args.editor = value()
    } else if (arg === '--backups') {
      args.backups = Number(value())
      if (!Number.isInteger(args.backups) || args.backups < 0) {
        throw new Error('--backups must be 0 or more')
      }
    } else if (!arg.startsWith('-')) {
      if (args.command === undefined) args.command = arg
      else args.files.push(arg)
    } else throw new Error(`Unknown option ${arg}`)
  }
  if (!Number.isInteger(args.port) || args.port <= 0 || args.port > 65535) {
    throw new Error('--port must be a port number')
  }
  return args
}

function main() {
  let args: Args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (e) {
    console.error(`backstage: ${(e as Error).message}\n\n${HELP}`)
    process.exit(1)
  }
  const takesFiles = args.command === 'validate' || args.command === 'resolve'
  const commands = ['dev', 'agents', 'validate', 'resolve', 'mcp']
  if (args.help || !commands.includes(args.command ?? '')) {
    console.log(HELP)
    process.exit(args.help ? 0 : 1)
  }
  if ((args.check || args.print) && args.command !== 'agents') {
    console.error(
      `backstage: --check and --print are for backstage agents\n\n${HELP}`,
    )
    process.exit(1)
  }
  if (args.command === 'mcp') {
    if (args.files.length !== 1 || args.files[0] !== 'add') {
      console.error(`backstage: use backstage mcp add\n\n${HELP}`)
      process.exit(1)
    }
    void mcpAdd(args)
    return
  }
  if (args.files.length && !takesFiles) {
    console.error(`backstage: unexpected argument ${args.files[0]}\n\n${HELP}`)
    process.exit(1)
  }
  if (args.command === 'agents') agents(args)
  else if (takesFiles) checkFiles(args)
  else dev(args)
}

/** `backstage validate` and `backstage resolve`. */
function checkFiles(args: Args) {
  const run = args.command === 'resolve' ? runResolve : runValidate
  const result = run({
    cwd: process.cwd(),
    files: args.files,
    configFile: args.config,
  })
  for (const line of result.output) {
    ;(result.exitCode === 0 ? console.log : console.error)(line)
  }
  process.exit(result.exitCode)
}

function agents(args: Args) {
  if (args.check && args.print) {
    console.error('backstage agents: use --check or --print, not both')
    process.exit(1)
  }
  const installed = findInstalledPackage(__dirname)
  if (!installed) {
    console.error(
      'backstage agents: cannot find the installed @unseenco/backstage package.json',
    )
    process.exit(1)
  }
  const result = runAgents({
    projectDir: process.cwd(),
    version: installed.version,
    packageDir: installed.dir,
    mode: args.check ? 'check' : args.print ? 'print' : 'write',
  })
  if (result.stdout) process.stdout.write(result.stdout)
  for (const message of result.messages) {
    ;(result.exitCode === 0 ? console.log : console.error)(
      `backstage agents: ${message}`,
    )
  }
  process.exit(result.exitCode)
}

async function mcpAdd(args: Args) {
  const cwd = process.cwd()
  const loaded = loadConfig({configFile: args.config, cwd})
  const dir = loaded.file ? path.dirname(loaded.file) : cwd
  const result = await runMcpAdd({
    dir,
    url: args.url,
    token: readMcpToken(dir),
  })
  for (const line of result.output) {
    ;(result.exitCode === 0 ? console.log : console.error)(line)
  }
  process.exit(result.exitCode)
}

function dev(args: Args) {
  const cwd = process.cwd()
  const loaded = loadConfig({configFile: args.config, cwd})
  if (!loaded.ok) {
    console.warn(
      `backstage dev: ${loaded.error}\nStudio will see no projects until it exists, e.g.\n  {"projects": {"<projectId>": "src/backstage/<projectId>.json"}}`,
    )
  }

  if (args.tokenFromEnvFile) {
    const dir = loaded.file ? path.dirname(loaded.file) : cwd
    const saved = ensureEnvToken({dir, key: args.envKey})
    args.token = saved.token
    const ref = args.envKey.startsWith('NEXT_PUBLIC_')
      ? `process.env.${args.envKey}`
      : `import.meta.env.${args.envKey}`
    console.log(
      saved.created
        ? `backstage dev: saved a new token to ${saved.file} as ${args.envKey}.\n  Pass it to Studio: studio.initialize({devServer: {token: ${ref}}})\n  Keep ${ENV_FILE} out of git.`
        : `backstage dev: using the token in ${saved.file} (${args.envKey}).`,
    )
  }

  const handler = createDevStateHandler({
    configFile: args.config,
    cwd,
    allowedOrigins: args.origins,
    token: args.token,
    backups: args.backups,
    editor: args.editor,
    mcp: args.mcp,
    onWrite(file, projectId) {
      console.log(`  saved ${projectId} → ${file}`)
    },
  })
  const middleware = toNodeMiddleware(handler)

  const mcpUrl = `http://127.0.0.1:${args.port}${DEV_SERVER_BASE_PATH}/mcp`

  const server = http.createServer((req, res) => middleware(req, res))
  // Loopback only: nothing else on the network can reach it.
  server.listen(args.port, '127.0.0.1', () => {
    console.log(
      `Backstage dev server on http://127.0.0.1:${args.port}${DEV_SERVER_BASE_PATH}`,
    )
    if (loaded.ok) {
      for (const [id, file] of Object.entries(loaded.config.projects)) {
        console.log(`  ${id} → ${file}`)
      }
    }
    const hint = agentsHint(
      loaded.file ? path.dirname(loaded.file) : cwd,
      findInstalledPackage(__dirname)?.version,
    )
    if (hint) console.log(hint)
    if (handler.mcp) {
      announceClaudeSetup({mcp: handler.mcp, url: mcpUrl, dir: cwd})
    }
  })
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      void whoAnswersAt(mcpUrl).then((who) => {
        console.error(
          who === 'backstage'
            ? `backstage dev: another Backstage server is already running on port ${args.port}. Use that one or stop it, or pick another port with --port.`
            : `backstage dev: port ${args.port} is in use by another program. Use --port to pick another.`,
        )
        process.exit(1)
      })
      return
    }
    throw err
  })
}

main()
