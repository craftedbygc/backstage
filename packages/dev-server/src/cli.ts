import http from 'http'
import {DEV_SERVER_BASE_PATH, DEV_SERVER_DEFAULT_PORT} from './protocol'
import {loadConfig} from './config'
import {createDevStateMiddleware} from './node'

const HELP = `Usage: backstage dev [options]

Runs the Backstage dev server, so Studio can save project state files.

Options:
  --port <n>        Port to listen on (default ${DEV_SERVER_DEFAULT_PORT})
  --config <file>   Config file (default: nearest backstage.config.json)
  --origin <url>    Extra origin allowed to call the server (repeatable).
                    localhost, 127.0.0.1 and [::1] are always allowed.
  --token <value>   Require this token (or set BACKSTAGE_DEV_TOKEN)
  -h, --help        Show this help
`

type Args = {
  command: string | undefined
  port: number
  config?: string
  origins: string[]
  token?: string
  help: boolean
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    command: undefined,
    port: DEV_SERVER_DEFAULT_PORT,
    origins: [],
    token: process.env.BACKSTAGE_DEV_TOKEN || undefined,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${arg} needs a value`)
      return v
    }
    if (arg === '-h' || arg === '--help') args.help = true
    else if (arg === '--port') args.port = Number(value())
    else if (arg === '--config') args.config = value()
    else if (arg === '--origin') args.origins.push(value())
    else if (arg === '--token') args.token = value()
    else if (!arg.startsWith('-') && args.command === undefined)
      args.command = arg
    else throw new Error(`Unknown option ${arg}`)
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
  if (args.help || args.command !== 'dev') {
    console.log(HELP)
    process.exit(args.help ? 0 : 1)
  }

  const cwd = process.cwd()
  const loaded = loadConfig({configFile: args.config, cwd})
  if (!loaded.ok) {
    console.warn(
      `backstage dev: ${loaded.error}\nStudio will see no projects until it exists, e.g.\n  {"projects": {"<projectId>": "src/backstage/<projectId>.json"}}`,
    )
  }

  const middleware = createDevStateMiddleware({
    configFile: args.config,
    cwd,
    allowedOrigins: args.origins,
    token: args.token,
    onWrite(file, projectId) {
      console.log(`  saved ${projectId} → ${file}`)
    },
  })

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
  })
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `backstage dev: port ${args.port} is in use. Is it already running? Use --port to pick another.`,
      )
      process.exit(1)
    }
    throw err
  })
}

main()
