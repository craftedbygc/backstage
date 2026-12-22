import {spawn} from 'child_process'
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'fs'
import {createServer} from 'http'
import type {AddressInfo} from 'net'
import {tmpdir} from 'os'
import path from 'path'
import {runTool} from '@unseenco/backstage/studio/ai/index'
import {handleMcpJsonRpc} from '../../packages/dev-server/src/mcpCore'
import {CASES} from './cases'
import {setupFixture} from './fixture'

const MODELS = (process.env.EVAL_MODELS ?? 'haiku,sonnet').split(',')
const ONLY = process.env.EVAL_ONLY
const TIMEOUT = 180_000

type Call = {name: string; args: unknown}

type Outcome = {
  model: string
  name: string
  passed: boolean
  why?: string
  calls: Call[]
  turns: number
  tokens: number
  costUsd: number
  seconds: number
  reply: string
}

/** The same MCP endpoint as the dev server, with this process as the one tab. */
async function startMcp(calls: Call[]) {
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const c of req) chunks.push(c as Buffer)
    const response = await handleMcpJsonRpc(
      new Request('http://localhost/mcp', {
        method: req.method,
        headers: {'content-type': 'application/json'},
        body:
          req.method === 'POST' ? Buffer.concat(chunks).toString() : undefined,
      }),
      {
        serverName: 'backstage-evals',
        serverVersion: '0',
        backend: {
          listSessions: () => ({
            sessions: [
              {sessionId: 'evals', title: 'Landing page', selected: true},
            ],
          }),
          useSession() {},
          call(name, args) {
            calls.push({name, args})
            return runTool(name, args) as any
          },
        },
      },
    )
    res.writeHead(response.status, {'content-type': 'application/json'})
    res.end(await response.text())
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`,
    close: () => server.close(),
  }
}

/** Headless Claude Code with the Backstage tools and nothing else. */
function ask(model: string, prompt: string, config: string, cwd: string) {
  return new Promise<any>((resolve, reject) => {
    const child = spawn(
      'claude',
      [
        '-p',
        '--model',
        model,
        '--tools',
        '',
        '--strict-mcp-config',
        '--mcp-config',
        config,
        '--allowedTools',
        'mcp__backstage',
        '--setting-sources',
        '',
        '--no-session-persistence',
        '--output-format',
        'json',
      ],
      {
        cwd,
        env: {...process.env, ENABLE_TOOL_SEARCH: 'false'},
        windowsHide: true,
      },
    )
    let out = ''
    let err = ''
    const timer = setTimeout(() => child.kill(), TIMEOUT)
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('error', reject)
    child.on('close', () => {
      clearTimeout(timer)
      try {
        resolve(JSON.parse(out))
      } catch {
        reject(
          new Error(`claude gave no result: ${(err || out).slice(0, 300)}`),
        )
      }
    })
    child.stdin.end(prompt)
  })
}

test('agents handle real requests', async () => {
  const fixture = await setupFixture()
  const calls: Call[] = []
  const mcp = await startMcp(calls)
  const cwd = mkdtempSync(path.join(tmpdir(), 'backstage-evals-'))
  const config = path.join(cwd, 'mcp.json')
  writeFileSync(
    config,
    JSON.stringify({mcpServers: {backstage: {type: 'http', url: mcp.url}}}),
  )
  const outcomes: Outcome[] = []
  try {
    for (const model of MODELS)
      for (const c of CASES) {
        if (ONLY && !c.name.includes(ONLY)) continue
        fixture.reset()
        calls.length = 0
        const before = fixture.others(c.touches)
        const started = Date.now()
        let why: string | undefined
        let result: any = {}
        try {
          result = await ask(model, c.prompt, config, cwd)
          if (result.is_error) throw new Error(`Agent error: ${result.result}`)
          if (!calls.length) throw new Error('It never used the tools')
          if (fixture.others(c.touches) !== before)
            throw new Error('It changed something nobody asked for')
          c.check(fixture, String(result.result))
        } catch (e) {
          why = (e as Error).message
        }
        const u = result.usage ?? {}
        outcomes.push({
          model,
          name: c.name,
          passed: !why,
          why,
          calls: [...calls],
          turns: result.num_turns ?? 0,
          tokens:
            (u.input_tokens ?? 0) +
            (u.cache_creation_input_tokens ?? 0) +
            (u.cache_read_input_tokens ?? 0) +
            (u.output_tokens ?? 0),
          costUsd: result.total_cost_usd ?? 0,
          seconds: (Date.now() - started) / 1000,
          reply: String(result.result ?? ''),
        })
        process.stdout.write(
          `${why ? 'FAIL' : 'ok  '} ${model} / ${c.name}${
            why ? `: ${why}` : ''
          }\n`,
        )
      }
  } finally {
    fixture.reset()
    mcp.close()
    rmSync(cwd, {recursive: true, force: true})
  }

  const mean = (xs: number[]) =>
    xs.reduce((a, b) => a + b, 0) / (xs.length || 1)
  for (const model of MODELS) {
    const mine = outcomes.filter((o) => o.model === model)
    process.stdout.write(
      `${model}: ${mine.filter((o) => o.passed).length}/${
        mine.length
      } passed, ` +
        `${mean(mine.map((o) => o.turns)).toFixed(1)} turns, ` +
        `${Math.round(mean(mine.map((o) => o.tokens)))} tokens and ` +
        `${mean(mine.map((o) => o.seconds)).toFixed(1)}s a request, ` +
        `$${mine.reduce((a, o) => a + o.costUsd, 0).toFixed(2)} in all\n`,
    )
  }
  const dir = path.join(__dirname, 'results')
  mkdirSync(dir, {recursive: true})
  writeFileSync(
    path.join(dir, 'latest.json'),
    JSON.stringify(outcomes, null, 2),
  )
  expect(outcomes.length).toBeGreaterThan(0)
})
