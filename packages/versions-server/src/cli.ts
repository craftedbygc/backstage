import path from 'path'
import {createVersionsServer, fileStorage} from './node'
import {generateKey, sha256Hex} from './crypto'
import {ID_PATTERN_SOURCE} from './protocol'

const HELP = `backstage-versions: the Backstage versions server

Usage:
  backstage-versions serve [--data <dir>] [--port <n>] [--host <host>]
      Serves the API with filesystem storage in <dir> (default ./versions-data).
      BACKSTAGE_VERSIONS_ROOT_KEY, when set, may create accounts over HTTP.

  backstage-versions account create <id> [--name <name>] [--data <dir>]
      Creates an account directly in <dir> and prints its first admin key.
      Use the admin key with the /v1/admin API to create sites and keys.
`

function option(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`)
  if (i === -1) return undefined
  const value = args[i + 1]
  if (value === undefined || value.startsWith('--')) {
    throw new Error(`--${name} needs a value`)
  }
  args.splice(i, 2)
  return value
}

async function main(argv: string[]): Promise<number> {
  const args = argv.slice()
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    process.stdout.write(HELP)
    return args.length === 0 ? 1 : 0
  }
  const data = path.resolve(option(args, 'data') ?? 'versions-data')

  if (args[0] === 'serve') {
    const port = Number(option(args, 'port') ?? 4719)
    const host = option(args, 'host') ?? '127.0.0.1'
    const server = createVersionsServer({
      storage: fileStorage(data),
      rootKey: process.env.BACKSTAGE_VERSIONS_ROOT_KEY || undefined,
    })
    await new Promise<void>((resolve) => server.listen(port, host, resolve))
    process.stdout.write(
      `Backstage versions server on http://${host}:${port}/v1 (data: ${data})\n`,
    )
    return new Promise(() => {})
  }

  if (args[0] === 'account' && args[1] === 'create') {
    const id = args[2]
    if (!id || !new RegExp(ID_PATTERN_SOURCE).test(id)) {
      process.stderr.write(
        'Give an account id: lowercase letters, digits and dashes.\n',
      )
      return 1
    }
    const name = option(args, 'name') ?? id
    const {directory} = fileStorage(data)
    const createdAt = new Date().toISOString()
    await directory.createAccount({id, name, createdAt})
    const {id: keyId, key} = generateKey('admin')
    await directory.createKey({
      id: keyId,
      kind: 'admin',
      accountId: id,
      name: 'admin',
      hash: await sha256Hex(key),
      createdAt,
    })
    process.stdout.write(
      `Created account ${id}. Admin key (shown once, keep it secret):\n${key}\n`,
    )
    return 0
  }

  process.stderr.write(HELP)
  return 1
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: Error) => {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  },
)
