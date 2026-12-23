import fs from 'fs'
import http from 'http'
import type {AddressInfo} from 'net'
import os from 'os'
import path from 'path'
import {claudeProjectDir, parseMcpUrl, readClaudeSetup} from './claudeCode'
import {announceClaudeSetup, inForeground, runMcpAdd} from './claudeSetup'
import type {Terminal} from './claudeSetup'
import {claudeMcpAddCommand, ensureMcpToken} from './mcpToken'

const url = 'http://localhost:5173/__backstage/mcp'
let root: string
let project: string
let env: NodeJS.ProcessEnv
let token: string

const writeJson = (file: string, value: unknown) =>
  fs.writeFileSync(file, JSON.stringify(value))
const configFile = () => path.join(root, 'claude', '.claude.json')
const config = () => JSON.parse(fs.readFileSync(configFile(), 'utf8'))
const server = (address: string, t: string) => ({
  type: 'http',
  url: address,
  headers: {Authorization: `Bearer ${t}`},
})
const setLocal = (servers: object) =>
  writeJson(configFile(), {
    projects: {[project.replace(/\\/g, '/')]: {mcpServers: servers}},
  })
const setup = (dir = project) => readClaudeSetup({dir, url, token, env})

/** Stands in for the `claude` command: adds and removes local servers. */
const FAKE_CLAUDE = `
const fs = require('fs')
const file = process.env.CLAUDE_CONFIG_DIR + '/.claude.json'
const args = process.argv.slice(2)
let config = {}
try { config = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
const key = process.env.FAKE_PROJECT
const servers = (((config.projects ??= {})[key] ??= {}).mcpServers ??= {})
if (args[1] === 'remove') delete servers[args[2]]
else {
  const [name, url] = args.slice(6)
  if (servers[name] || (process.env.FAKE_FAIL && url.includes(process.env.FAKE_FAIL))) {
    console.error('failed on ' + JSON.stringify(args.at(-1)))
    process.exit(1)
  }
  servers[name] = {type: 'http', url, headers: {Authorization: args.at(-1).replace('Authorization: ', '')}}
}
fs.writeFileSync(file, JSON.stringify(config))
`

beforeEach(() => {
  root = fs.realpathSync.native(
    fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-claude-')),
  )
  project = path.join(root, 'project')
  const bin = path.join(root, 'bin')
  for (const dir of [project, bin, path.join(root, 'claude')]) fs.mkdirSync(dir)
  const script = path.join(bin, 'claude.js')
  fs.writeFileSync(script, FAKE_CLAUDE)
  fs.writeFileSync(
    path.join(bin, 'claude.cmd'),
    `@"${process.execPath}" "%~dp0claude.js" %*\r\n`,
  )
  fs.writeFileSync(
    path.join(bin, 'claude'),
    `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`,
    {mode: 0o755},
  )
  env = {
    PATH: bin,
    PATHEXT: '.CMD',
    SystemRoot: process.env.SystemRoot,
    CLAUDE_CONFIG_DIR: path.join(root, 'claude'),
    FAKE_PROJECT: project.replace(/\\/g, '/'),
  }
  token = ensureMcpToken(project).token
})

afterEach(() => fs.rmSync(root, {recursive: true, force: true}))

describe('readClaudeSetup', () => {
  test('finds this server in each scope', () => {
    expect(setup().status).toBe('missing')
    setLocal({'backstage-local': server(url, token)})
    expect(setup().status).toBe('registered')
    writeJson(configFile(), {mcpServers: {other: server(url, token)}})
    expect(setup().status).toBe('registered')
    fs.rmSync(configFile())
    writeJson(path.join(project, '.mcp.json'), {
      mcpServers: {'backstage-local': server(url, token)},
    })
    const inside = path.join(project, 'app')
    fs.mkdirSync(inside)
    expect(setup(inside).status).toBe('registered')
  })

  test('takes localhost and 127.0.0.1 as the same address', () => {
    setLocal({
      'backstage-local': server(url.replace('localhost', '127.0.0.1'), token),
    })
    expect(setup().status).toBe('registered')
  })

  test('tells an old token from another address', () => {
    setLocal({'backstage-local': server(url, 'old')})
    expect(setup()).toMatchObject({
      status: 'token',
      replaces: server(url, 'old'),
      otherNames: [],
    })
    const other = 'http://localhost:9999/__backstage/mcp'
    setLocal({'backstage-local': server(other, token)})
    expect(setup()).toMatchObject({status: 'elsewhere', url: other})
  })

  test('two addresses it can’t read aren’t the same', () => {
    setLocal({bs: server('also not a url', 'old')})
    expect(
      readClaudeSetup({dir: project, url: 'not a url', token, env}),
    ).toEqual({status: 'missing', otherNames: []})
  })

  test('reads the project key that `claude` writes', () => {
    const key = project.replace(/\\/g, '/')
    const flipped = key[0].toLowerCase() + key.slice(1).toUpperCase()
    writeJson(configFile(), {
      projects: {
        [flipped]: {mcpServers: {'backstage-local': server(url, 'old')}},
        [key]: {mcpServers: {'backstage-local': server(url, token)}},
      },
    })
    expect(setup().status).toBe('registered')
  })

  test('a local entry hides a shared one of the same name', () => {
    writeJson(path.join(project, '.mcp.json'), {
      mcpServers: {'backstage-local': server(url, token)},
    })
    setLocal({'backstage-local': server('http://localhost:1/mcp', token)})
    expect(setup().status).toBe('elsewhere')
  })

  test('expands variables, and trusts one that isn’t set here', () => {
    const shared = (header: string) =>
      writeJson(path.join(project, '.mcp.json'), {
        mcpServers: {'backstage-local': server(url, header)},
      })
    shared('${MY_TOKEN}')
    expect(setup().status).toBe('registered')
    env.MY_TOKEN = 'old'
    expect(setup().status).toBe('token')
    env.MY_TOKEN = token
    expect(setup().status).toBe('registered')
  })

  test('a worktree shares the entry of its main checkout', () => {
    const gitDir = path.join(project, '.git', 'worktrees', 'wt')
    fs.mkdirSync(gitDir, {recursive: true})
    fs.writeFileSync(path.join(gitDir, 'commondir'), '../..\n')
    const app = path.join(root, 'wt', 'app')
    fs.mkdirSync(app, {recursive: true})
    fs.writeFileSync(path.join(root, 'wt', '.git'), `gitdir: ${gitDir}\n`)
    expect(claudeProjectDir(app)).toBe(project)
    expect(claudeProjectDir(path.join(project, 'src'))).toBe(project)
  })
})

describe('announceClaudeSetup', () => {
  let out: string[]
  beforeEach(() => (out = []))

  const announce = (
    answer?: string,
    terminal = answer !== undefined,
    address = url,
  ) =>
    announceClaudeSetup({
      mcp: {
        token,
        tokenFile: path.join(project, '.backstage', 'mcp-token'),
        command: (u) => claudeMcpAddCommand(u, token),
        close() {},
      },
      url: address,
      dir: path.join(project, 'elsewhere'),
      env,
      log: (message) => out.push(message),
      terminal: (terminal
        ? {
            write: (text) => out.push(text),
            onLine(listener) {
              const timer = setTimeout(() => {
                listener('r')
                if (answer) listener(answer)
              }, 0)
              return () => clearTimeout(timer)
            },
          }
        : undefined) as Terminal | undefined,
    })

  test('says nothing when it’s registered', async () => {
    setLocal({'backstage-local': server(url, token)})
    await announce('y').done
    expect(out).toEqual([])
  })

  test('without a terminal, prints a command that leaves the token out', async () => {
    await announce().done
    expect(out.join('')).toContain(
      `npx backstage mcp add --config ${project.replace(/\\/g, '/')}/backstage.config.json --url ${url}`,
    )
    expect(out.join('')).not.toContain(token)
    expect(fs.existsSync(configFile())).toBe(false)
  })

  test('without the claude command, prints the whole one', async () => {
    env.PATH = ''
    await announce('y').done
    expect(out.join('')).toContain(claudeMcpAddCommand(url, token))
  })

  test('adds it on a yes, and replaces an old entry', async () => {
    await announce('y').done
    expect(setup().status).toBe('registered')
    setLocal({
      'backstage-local': server('http://localhost:1/mcp', 'old'),
      kept: server('http://localhost:2/mcp', 'x'),
    })
    await announce('yes').done
    expect(setup().status).toBe('registered')
    const [local] = Object.values<any>(config().projects)
    expect(Object.keys(local.mcpServers).sort()).toEqual([
      'backstage-local',
      'kept',
    ])
    expect(out.join('')).not.toContain(token)
  })

  test('leaves an entry with another name alone, and says so', async () => {
    const own = {...server(url, 'old'), headersHelper: 'mine'}
    setLocal({bs: own})
    await announce('y').done
    expect(out.join('')).toContain('(bs) has an old token')
    const [local] = Object.values<any>(config().projects)
    expect(local.mcpServers).toEqual({
      bs: own,
      'backstage-local': server(url, token),
    })
  })

  test('only explains HTTPS, as Claude Code may not trust the certificate', async () => {
    await announce('y', true, url.replace('http:', 'https:')).done
    expect(out.join('')).toContain('NODE_EXTRA_CA_CERTS')
    expect(out.join('')).not.toContain('now?')
    expect(setup().status).toBe('missing')
  })

  test('remembers a no, but asks about something new', async () => {
    await announce('n').done
    expect(setup().status).toBe('missing')
    out = []
    await announce('y').done
    expect(out).toEqual([])
    setLocal({'backstage-local': server(url, 'old')})
    await announce('y').done
    expect(setup().status).toBe('registered')
  })

  test('stops asking when the server stops', async () => {
    const pending = announce('')
    await new Promise((r) => setTimeout(r, 50))
    pending.cancel()
    await pending.done
    expect(setup().status).toBe('missing')
  })

  test('says what is at the address Claude Code has', async () => {
    let health: object = {name: 'backstage-dev-server', ok: true}
    const other = http.createServer((_req, res) =>
      res.end(JSON.stringify(health)),
    )
    await new Promise<void>((r) => other.listen(0, '127.0.0.1', r))
    const {port} = other.address() as AddressInfo
    setLocal({
      'backstage-local': server(
        `http://127.0.0.1:${port}/__backstage/mcp`,
        token,
      ),
    })
    try {
      await announce().done
      expect(out.join('')).toContain('Another Backstage server is running')
      expect(out.join('')).toContain(`on port ${port}`)
      out = []
      health = {}
      await announce().done
      expect(out.join('')).toContain('Something else is running')
    } finally {
      await new Promise((r) => other.close(r))
    }
    out = []
    await announce().done
    expect(out.join('')).toContain('Nothing is running there')
  })
})

describe('backstage mcp add', () => {
  test('adds it, once', async () => {
    const add = () => runMcpAdd({dir: project, url, token, env})
    expect(await add()).toMatchObject({exitCode: 0})
    expect(setup().status).toBe('registered')
    expect((await add()).output[0]).toContain('already')
  })

  test('puts the old entry back when adding fails', async () => {
    const old = {
      ...server('http://localhost:1/__backstage/mcp', 'old-secret'),
    }
    Object.assign(old.headers, {'X-Mine': 'a b'})
    setLocal({'backstage-local': old})
    env.FAKE_FAIL = ':5173'
    const failed = await runMcpAdd({dir: project, url, token, env})
    expect(failed.exitCode).toBe(1)
    expect(failed.output[0]).toContain('back as it was')
    expect(failed.output[0]).not.toContain('old-secret')
    const [local] = Object.values<any>(config().projects)
    expect(local.mcpServers['backstage-local'].url).toBe(old.url)
  })

  test('changes nothing when it couldn’t put the old entry back', async () => {
    if (process.platform !== 'win32') return
    const old = {...server('http://localhost:1/mcp', 'old'), timeout: 5}
    setLocal({'backstage-local': old})
    const failed = await runMcpAdd({dir: project, url, token, env})
    expect(failed.exitCode).toBe(1)
    const [local] = Object.values<any>(config().projects)
    expect(local.mcpServers).toEqual({'backstage-local': old})
  })

  test('completes or rejects an address', async () => {
    expect(parseMcpUrl('http://localhost:5173')).toBe(url)
    expect(parseMcpUrl('http://localhost:5173/x/mcp?a=b')).toBe(
      'http://localhost:5173/x/mcp',
    )
    for (const bad of ['localhost:5173', 'x', '', 'http://localhost:1/app']) {
      expect(parseMcpUrl(bad)).toBeUndefined()
    }
    setLocal({'backstage-local': server('x', 'old')})
    const before = config()
    const result = await runMcpAdd({dir: project, url: 'y', token, env})
    expect(result.exitCode).toBe(1)
    expect(config()).toEqual(before)
  })

  test('needs a token, and hides it in errors', async () => {
    const none = await runMcpAdd({dir: project, url, token: undefined, env})
    expect(none.exitCode).toBe(1)
    env.FAKE_FAIL = ':5173'
    const failed = await runMcpAdd({dir: project, url, token, env})
    expect(failed.exitCode).toBe(1)
    expect(failed.output[0]).toContain('failed on')
    expect(failed.output[0]).not.toContain(token)
  })

  test('hides a token with quotes and backslashes too', async () => {
    env.FAKE_FAIL = ':5173'
    const odd = 'se"cr\\et'
    const failed = await runMcpAdd({dir: project, url, token: odd, env})
    expect(failed.exitCode).toBe(1)
    expect(failed.output[0]).not.toMatch(/se.*cr.*et/)
  })
})

test('a background process is told apart from a foreground one', () => {
  expect(inForeground(() => 'Sl+\n', 'linux')).toBe(true)
  expect(inForeground(() => 'S\n', 'darwin')).toBe(false)
  const noPs = () => {
    throw new Error('ENOENT')
  }
  expect(inForeground(noPs, 'linux')).toBe(false)
  expect(inForeground(noPs, 'win32')).toBe(true)
})
