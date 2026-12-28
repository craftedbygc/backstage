import path from 'path'
import {createVersionsServer, fileStorage} from './node'
import {generateKey, sha256Hex} from './crypto'
import {ID_PATTERN_SOURCE} from './protocol'
import {adminClient, pickMember} from './adminClient'
import {HELP} from './cliHelp'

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
  const server = option(args, 'server') ?? process.env.BACKSTAGE_VERSIONS_SERVER
  if (server && args[0] !== 'serve') return remote(server, args)
  if (args[0] === 'site' || args[0] === 'key')
    throw new Error(
      `\`${args[0]}\` commands need --server <url> (or BACKSTAGE_VERSIONS_SERVER).`,
    )
  const data = path.resolve(option(args, 'data') ?? 'versions-data')

  if (args[0] === 'serve') {
    const port = Number(option(args, 'port') ?? 4719)
    const host = option(args, 'host') ?? '127.0.0.1'
    const server = createVersionsServer({
      storage: fileStorage(data),
      rootKey: process.env.BACKSTAGE_VERSIONS_ROOT_KEY || undefined,
      keySecret: process.env.BACKSTAGE_VERSIONS_KEY_SECRET || undefined,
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

const print = (value: unknown) =>
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)

function origins(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined
  if (value === 'none') return []
  return value
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
}

function secret(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Set ${name}.`)
  return value
}

/** Admin commands over HTTP. */
async function remote(server: string, args: string[]): Promise<number> {
  const [group, command, ...rest] = args
  const name = option(args, 'name')
  const originList = origins(option(args, 'origins'))
  const agents = option(args, 'agents')
  if (agents !== undefined && agents !== 'on' && agents !== 'off')
    throw new Error('--agents is on or off')
  const [first, second] = rest.filter((a) => !a.startsWith('--'))

  if (group === 'account' && command === 'create' && first) {
    const client = adminClient({
      server,
      key: secret('BACKSTAGE_VERSIONS_ROOT_KEY'),
    })
    const {account, adminKey} = await client.createAccount(first, name)
    process.stdout.write(
      `Created account ${account.id}. Admin key (shown once, keep it secret):\n${adminKey.key}\n`,
    )
    return 0
  }

  if (group === 'account' && command === 'domain') {
    const [action, account, domain] = rest.filter((a) => !a.startsWith('--'))
    const root = adminClient({
      server,
      key: secret('BACKSTAGE_VERSIONS_ROOT_KEY'),
    })
    if (action === 'add' && account && domain)
      return (print(await root.addAccountDomain(account, domain)), 0)
    if (action === 'list' && account)
      return (print(await root.listAccountDomains(account)), 0)
    if (action === 'remove' && account && domain)
      return (print(await root.removeAccountDomain(account, domain)), 0)
  }

  if (group === 'account' && command === 'member') {
    const [action, account, who] = rest.filter((a) => !a.startsWith('--'))
    const root = adminClient({
      server,
      key: secret('BACKSTAGE_VERSIONS_ROOT_KEY'),
    })
    if (action === 'list' && account)
      return (print(await root.listAccountMembers(account)), 0)
    if (action === 'remove' && account && who) {
      const {member, matches} = pickMember(
        await root.listAccountMembers(account),
        who,
      )
      if (!member) {
        process.stderr.write(
          matches.length === 0
            ? `Nobody in ${account} matches ${who}. \`account member list ${account}\` shows who is in it.\n`
            : `${
                matches.length
              } people in ${account} have ${who}. Nobody was removed; run again with one person id:\n${matches
                .map((m) => `  ${m.personId}  ${m.name}  joined ${m.joinedAt}`)
                .join('\n')}\n`,
        )
        return 1
      }
      const result = await root.removeAccountMember(account, member.personId)
      print(result)
      process.stdout.write(
        `Removed ${result.removed.name} <${result.removed.email}> from ${account}; ${result.sessionsEnded} Studio session(s) ended.\n`,
      )
      if (result.rejoinsThrough)
        process.stdout.write(
          `They are not locked out: ${result.rejoinsThrough} is still listed for ${account}, so signing in with Google makes them a member again. To stop that, remove the domain (\`account domain remove ${account} ${result.rejoinsThrough}\`), which also stops everyone else from it joining.\n`,
        )
      return 0
    }
  }

  if (group === 'account' && command === 'issuer') {
    const [action, account, issuer] = rest.filter((a) => !a.startsWith('--'))
    const root = adminClient({
      server,
      key: secret('BACKSTAGE_VERSIONS_ROOT_KEY'),
    })
    if (action === 'add' && account && issuer)
      return (print(await root.addAccountIssuer(account, issuer)), 0)
    if (action === 'list' && account)
      return (print(await root.listAccountIssuers(account)), 0)
    if (action === 'remove' && account && issuer)
      return (print(await root.removeAccountIssuer(account, issuer)), 0)
    if (action === 'reset' && account && issuer)
      return (print(await root.resetClaudeLinks(account, issuer)), 0)
  }

  const client = adminClient({
    server,
    key: secret('BACKSTAGE_VERSIONS_ADMIN_KEY'),
  })
  if (group === 'site') {
    if (command === 'list') return (print(await client.listSites()), 0)
    if (command === 'create' && first)
      return (
        print(
          await client.createSite(first, {name, allowedOrigins: originList}),
        ),
        0
      )
    if (command === 'update' && first)
      return (
        print(
          await client.updateSite(first, {
            name,
            allowedOrigins: originList,
            ...(agents === undefined ? {} : {mcpEnabled: agents === 'on'}),
          }),
        ),
        0
      )
  }
  if (group === 'key') {
    if (command === 'default' && first) {
      const key = args.includes('--rotate')
        ? await client.rotateDefaultKey(first)
        : await client.defaultKey(first)
      process.stdout.write(`${key.key}\n`)
      return 0
    }
    if (command === 'list' && first)
      return (print(await client.listKeys(first)), 0)
    if (command === 'create' && first) {
      if (!name) throw new Error('Give the key a --name.')
      const key = await client.createKey(first, name)
      process.stdout.write(
        `Created key ${key.id} (${key.name}) for site ${first}. Shown once:\n${key.key}\n`,
      )
      return 0
    }
    if (command === 'revoke' && first && second)
      return (print(await client.revokeKey(first, second)), 0)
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
