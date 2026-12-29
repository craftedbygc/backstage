import fs from 'fs'
import os from 'os'
import path from 'path'
import http from 'http'
import type {AddressInfo} from 'net'
import {createDevStateHandler} from './handler'
import {createDevStateMiddleware} from './node'
import type {NodeMiddleware} from './node'
import {backstageDevServer} from './vite'

const state = (revision: string) => ({
  sheetsById: {},
  revisionHistory: [revision],
  definitionVersion: '0.4.0',
})

let root: string

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-dev-server-'))
  fs.writeFileSync(
    path.join(root, 'backstage.config.json'),
    JSON.stringify({projects: {home: 'src/state/home.json'}}),
  )
})

afterEach(() => {
  fs.rmSync(root, {recursive: true, force: true})
})

const req = (
  route: string,
  init: RequestInit & {headers?: Record<string, string>} = {},
) =>
  new Request(`http://localhost:5173/__backstage${route}`, {
    ...init,
    headers: {
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      'x-backstage-dev': '1',
      ...(init.headers ?? {}),
    },
  })

const put = (body: unknown, headers: Record<string, string> = {}) =>
  req('/state/home', {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: {'content-type': 'application/json', ...headers},
  })

const stateFile = () => path.join(root, 'src/state/home.json')

describe('createDevStateHandler', () => {
  it('reports configured projects on /health', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(req('/health'))
    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:5173',
    )
    expect(await res.json()).toMatchObject({
      ok: true,
      apiVersion: 1,
      projects: ['home'],
    })
  })

  it('finds the config in a parent folder', async () => {
    const nested = path.join(root, 'apps/site')
    fs.mkdirSync(nested, {recursive: true})
    const handle = createDevStateHandler({cwd: nested})
    await handle(put(state('r1')))
    expect(fs.existsSync(stateFile())).toBe(true)
  })

  it('reports a missing config without failing /health', async () => {
    fs.rmSync(path.join(root, 'backstage.config.json'))
    const handle = createDevStateHandler({cwd: root})
    const body = await (await handle(req('/health'))).json()
    expect(body.projects).toEqual([])
    expect(body.configError).toMatch(/backstage\.config\.json/)
  })

  it('writes the state file, pretty-printed, creating folders', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(put(state('r1')))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      ok: true,
      projectId: 'home',
      path: 'src/state/home.json',
      revision: 'r1',
    })
    expect(fs.readFileSync(stateFile(), 'utf8')).toBe(
      JSON.stringify(state('r1'), null, 2) + '\n',
    )
  })

  it('serves the file on GET, 404 before it exists', async () => {
    const handle = createDevStateHandler({cwd: root})
    expect((await handle(req('/state/home'))).status).toBe(404)
    await handle(put(state('r1')))
    const res = await handle(req('/state/home'))
    expect(res.status).toBe(200)
    expect((await res.json()).revisionHistory).toEqual(['r1'])
  })

  it("reports each project's revision on disk in /health", async () => {
    const handle = createDevStateHandler({cwd: root})
    const health = async () => await (await handle(req('/health'))).json()
    expect((await health()).revisions).toEqual({home: null})
    await handle(put(state('r1')))
    expect((await health()).revisions).toEqual({home: 'r1'})
    // Changed outside the dev server, e.g. by a git pull.
    fs.writeFileSync(stateFile(), JSON.stringify(state('r2-longer')))
    expect((await health()).revisions).toEqual({home: 'r2-longer'})
  })

  it('backs up the previous file before replacing it, keeping the newest N', async () => {
    const handle = createDevStateHandler({cwd: root, backups: 2})
    const dir = path.join(root, '.backstage/backups/home')
    await handle(put(state('r1')))
    expect(fs.existsSync(dir)).toBe(false)

    await handle(put(state('r1'))) // same contents: nothing to back up
    expect(fs.existsSync(dir)).toBe(false)

    for (const r of ['r2', 'r3', 'r4']) await handle(put(state(r)))
    const kept = fs.readdirSync(dir).sort()
    expect(kept).toHaveLength(2)
    const heads = kept.map(
      (n) =>
        JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'))
          .revisionHistory[0],
    )
    expect(heads).toEqual(['r2', 'r3'])
    expect(
      fs.readFileSync(path.join(root, '.backstage/.gitignore'), 'utf8'),
    ).toMatch(/^\*$/m)
  })

  it("opens the state file at an object's entry", async () => {
    const opened: Array<[string, number, number]> = []
    const handle = createDevStateHandler({
      cwd: root,
      launchEditor: (file, line, column) => {
        opened.push([file, line, column])
        return {ok: true, editor: 'code'}
      },
    })
    const open = (body?: unknown) =>
      handle(
        req('/open/home', {
          method: 'POST',
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      )

    expect((await open()).status).toBe(404) // no file yet
    await handle(
      put({
        ...state('r1'),
        sheetsById: {
          Scene: {staticOverrides: {byObject: {Box: {x: 1}}}},
        },
      }),
    )
    const lines = fs.readFileSync(stateFile(), 'utf8').split('\n')

    const res = await open({sheetId: 'Scene', objectKey: 'Box'})
    expect(res.status).toBe(200)
    const boxLine = lines.findIndex((l) => l.includes('"Box"')) + 1
    expect(await res.json()).toEqual({
      ok: true,
      path: 'src/state/home.json',
      line: boxLine,
      editor: 'code',
    })
    expect(opened[0]).toEqual([
      stateFile(),
      boxLine,
      lines[boxLine - 1].indexOf('"') + 1,
    ])

    // An object with no entry yet: its sheet.
    await open({sheetId: 'Scene', objectKey: 'Nope'})
    expect(opened[1][1]).toBe(lines.findIndex((l) => l.includes('"Scene"')) + 1)

    // No object: the top of the file.
    await open()
    expect(opened[2].slice(1)).toEqual([1, 1])

    expect((await handle(req('/open/home'))).status).toBe(405)
  })

  it('reports a missing editor, and can turn opening off', async () => {
    await createDevStateHandler({cwd: root})(put(state('r1')))
    const none = createDevStateHandler({
      cwd: root,
      launchEditor: () => ({ok: false, message: 'No editor found.'}),
    })
    const res = await none(req('/open/home', {method: 'POST'}))
    expect(res.status).toBe(500)
    expect(await res.json()).toMatchObject({error: 'no-editor'})

    const off = createDevStateHandler({cwd: root, launchEditor: false})
    expect((await off(req('/open/home', {method: 'POST'}))).status).toBe(404)
  })

  it('makes no backups with backups: 0', async () => {
    const handle = createDevStateHandler({cwd: root, backups: 0})
    await handle(put(state('r1')))
    await handle(put(state('r2')))
    expect(fs.existsSync(path.join(root, '.backstage'))).toBe(false)
  })

  it('answers 409 when the file changed on disk since it was loaded', async () => {
    const handle = createDevStateHandler({cwd: root})
    await handle(put(state('r1')))
    fs.writeFileSync(stateFile(), JSON.stringify(state('from-git')))

    const conflict = await handle(
      put(state('r2'), {'x-backstage-expect-revision': 'r1'}),
    )
    expect(conflict.status).toBe(409)
    expect(await conflict.json()).toMatchObject({
      error: 'changed-on-disk',
      revision: 'from-git',
    })

    // Without the header it overwrites.
    expect((await handle(put(state('r2')))).status).toBe(200)
  })

  it('accepts a matching expected revision', async () => {
    const handle = createDevStateHandler({cwd: root})
    await handle(put(state('r1')))
    const res = await handle(
      put(state('r2'), {'x-backstage-expect-revision': 'r1'}),
    )
    expect(res.status).toBe(200)
  })

  it('writes a new file whatever revision is expected', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(
      put(state('r1'), {'x-backstage-expect-revision': 'no-file'}),
    )
    expect(res.status).toBe(200)
  })

  it('refuses projects that are not configured', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(
      req('/state/other', {method: 'PUT', body: JSON.stringify(state('r'))}),
    )
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('unknown-project')
  })

  it('never writes outside the config folder', async () => {
    const handle = createDevStateHandler({
      config: {projects: {home: '../escape.json'}},
      root,
    })
    const res = await handle(put(state('r1')))
    expect(res.status).toBe(500)
    expect(fs.existsSync(path.join(root, '../escape.json'))).toBe(false)
  })

  it('rejects bodies that are not project state', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(put({hello: 'world'}))
    expect(res.status).toBe(400)
    expect(fs.existsSync(stateFile())).toBe(false)
  })

  it('rejects invalid state with the validator messages', async () => {
    const handle = createDevStateHandler({cwd: root})
    const body = state('r1') as any
    body.sheetsById = {
      Main: {
        staticOverrides: {byObject: {}},
        sequencesById: {
          default: {
            type: 'PositionalSequence',
            length: -1,
            subUnitsPerUnit: 30,
            tracksByObject: {},
          },
        },
      },
    }
    const res = await handle(put(body))
    expect(res.status).toBe(400)
    expect((await res.json()).message).toContain(
      '/sheetsById/Main/sequencesById/default/length: must be ≥ 0',
    )
    expect(fs.existsSync(stateFile())).toBe(false)
  })

  it('rejects requests without the custom header', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(req('/health', {headers: {'x-backstage-dev': ''}}))
    expect(res.status).toBe(400)
  })

  it('rejects other origins, with no CORS grant', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(put(state('r1'), {origin: 'https://evil.example'}))
    expect(res.status).toBe(403)
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
    expect(fs.existsSync(stateFile())).toBe(false)
  })

  it('allows extra origins when configured', async () => {
    const handle = createDevStateHandler({
      cwd: root,
      allowedOrigins: ['https://my-app.test'],
    })
    const res = await handle(
      req('/health', {headers: {origin: 'https://my-app.test'}}),
    )
    expect(res.status).toBe(200)
  })

  it('rejects foreign Host headers (DNS rebinding)', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(
      req('/health', {headers: {host: 'evil.example:5173'}}),
    )
    expect(res.status).toBe(403)
  })

  it('answers preflights, including Private Network Access', async () => {
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(
      req('/state/home', {
        method: 'OPTIONS',
        headers: {
          'x-backstage-dev': '',
          'access-control-request-method': 'PUT',
          'access-control-request-private-network': 'true',
        },
      }),
    )
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-methods')).toContain('PUT')
    expect(res.headers.get('access-control-allow-headers')).toContain(
      'x-backstage-dev',
    )
    expect(res.headers.get('access-control-allow-private-network')).toBe('true')
  })

  it('checks the token when one is set', async () => {
    const handle = createDevStateHandler({cwd: root, token: 'secret'})
    expect((await handle(req('/health'))).status).toBe(403)
    const ok = await handle(
      req('/health', {headers: {'x-backstage-token': 'secret'}}),
    )
    expect(ok.status).toBe(200)
  })

  it('refuses state larger than the limit', async () => {
    const handle = createDevStateHandler({cwd: root, maxBodyBytes: 20})
    const res = await handle(put(state('r1')))
    expect(res.status).toBe(413)
  })

  it('calls onWrite with the absolute path', async () => {
    const onWrite = jest.fn()
    const handle = createDevStateHandler({cwd: root, onWrite})
    await handle(put(state('r1')))
    expect(onWrite).toHaveBeenCalledWith(stateFile(), 'home')
  })
})

describe('createDevStateMiddleware', () => {
  it('serves routes over HTTP and passes others to next()', async () => {
    const middleware = createDevStateMiddleware({cwd: root})
    const server = http.createServer(
      (rq: http.IncomingMessage, rs: http.ServerResponse) =>
        middleware(rq, rs, () => {
          rs.statusCode = 418
          rs.end('app')
        }),
    )
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const {port} = server.address() as AddressInfo
    const base = `http://127.0.0.1:${port}`
    try {
      const write = await fetch(`${base}/__backstage/state/home`, {
        method: 'PUT',
        headers: {'x-backstage-dev': '1', 'content-type': 'application/json'},
        body: JSON.stringify(state('r1')),
      })
      expect(write.status).toBe(200)
      expect(fs.existsSync(stateFile())).toBe(true)

      const other = await fetch(`${base}/index.html`)
      expect(other.status).toBe(418)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})

describe('project settings', () => {
  const configFile = () => path.join(root, 'backstage.config.json')
  const writeConfig = (text: string) => fs.writeFileSync(configFile(), text)
  const readConfig = () => fs.readFileSync(configFile(), 'utf8')
  const putSettings = (
    body: unknown,
    init: {method?: string; headers?: Record<string, string>} = {},
  ) =>
    req('/settings', {
      method: 'PUT',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      ...init,
    })
  const everyFile = () =>
    (fs.readdirSync(root, {recursive: true}) as string[]).sort()

  it('reports the settings and the state files on /health', async () => {
    writeConfig(
      JSON.stringify({
        projects: {home: 'src/state/home.json'},
        settings: {numberPrecision: 4},
      }),
    )
    const handle = createDevStateHandler({cwd: root})
    expect(await (await handle(req('/health'))).json()).toMatchObject({
      files: {home: 'src/state/home.json'},
      settings: {numberPrecision: 4},
      settingsWritable: true,
    })
  })

  it('leaves out settings that are wrong, and says so', async () => {
    writeConfig(
      JSON.stringify({
        projects: {home: 'src/state/home.json'},
        settings: {accentHex: 'red', numberPrecision: 4, colour: 'blue'},
      }),
    )
    const handle = createDevStateHandler({cwd: root})
    const body = await (await handle(req('/health'))).json()
    expect(body.projects).toEqual(['home'])
    expect(body.settings).toEqual({numberPrecision: 4})
    expect(body.settingsError).toMatch(/accentHex.*colour/)
  })

  it('writes a setting, changing nothing else in the file or folder', async () => {
    const text = [
      '{',
      '    "$schema": "./x.json",',
      '    "projects": {',
      '        "home": "src/state/home.json"',
      '    },',
      '    "extra": [1, 2]',
      '}',
      '',
    ]
    writeConfig(text.join('\r\n').replace('[1, 2]', '1'))
    const before = readConfig()
    const files = everyFile()
    const handle = createDevStateHandler({cwd: root})

    const res = await handle(putSettings({accentHex: '#c026d3'}))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      ok: true,
      settings: {accentHex: '#c026d3'},
    })
    expect(readConfig()).toBe(
      before.replace(
        '"extra": 1',
        [
          '"extra": 1,',
          '    "settings": {',
          '        "accentHex": "#c026d3"',
          '    }',
        ].join('\r\n'),
      ),
    )
    expect(everyFile()).toEqual(files)

    // `null` takes it out again, and the empty block with it.
    await handle(putSettings({accentHex: null}))
    expect(readConfig()).toBe(before)
  })

  it('writes preview sizes', async () => {
    const handle = createDevStateHandler({cwd: root})
    const previewSizes = {Laptop: {width: 1280, height: 800}}
    const res = await handle(putSettings({previewSizes}))
    expect((await res.json()).settings).toEqual({previewSizes})
    expect(JSON.parse(readConfig()).settings).toEqual({previewSizes})
  })

  it('reads a theme, leaving out and reporting what is wrong in it', async () => {
    writeConfig(
      JSON.stringify({
        projects: {home: 'home.json'},
        settings: {
          theme: {
            accent: '#5b6cff',
            radius: 99,
            colour: 'blue',
            dark: {panel: '#10131c', tray: 'black', rowHeight: 28},
          },
        },
      }),
    )
    const handle = createDevStateHandler({cwd: root})
    const body = await (await handle(req('/health'))).json()
    expect(body.settings).toEqual({
      theme: {accent: '#5b6cff', dark: {panel: '#10131c'}},
    })
    expect(body.settingsError.split(/(?<=\.) /)).toEqual([
      'settings.theme.radius must be a number from 0 to 16.',
      "settings.theme.colour isn't part of a theme.",
      'settings.theme.dark.tray must be a hex colour such as #617a8d.',
      "settings.theme.dark.rowHeight can't differ between colour modes: set theme.rowHeight.",
    ])
  })

  it('keeps the settings it wasn’t asked to change', async () => {
    const handle = createDevStateHandler({cwd: root})
    await handle(putSettings({numberPrecision: 2}))
    await handle(putSettings({collapseOutlineFolders: true}))
    expect(JSON.parse(readConfig()).settings).toEqual({
      numberPrecision: 2,
      collapseOutlineFolders: true,
    })
  })

  describe('ease presets', () => {
    const soft = [0.2, 0.9, 0.3, 1.1]
    const card = {type: 'spring', bounce: 0.4}
    const presetsInFile = () => JSON.parse(readConfig()).settings?.easePresets

    it('adds, replaces and deletes presets by name', async () => {
      const handle = createDevStateHandler({cwd: root})
      const added = await handle(
        putSettings({easePresets: {'Soft land': soft, 'Card pop': card}}),
      )
      expect(added.status).toBe(200)
      expect((await added.json()).settings.easePresets).toEqual({
        'Soft land': soft,
        'Card pop': card,
      })

      await handle(putSettings({easePresets: {'Soft land': [0, 0, 1, 1]}}))
      expect(presetsInFile()).toEqual({
        'Soft land': [0, 0, 1, 1],
        'Card pop': card,
      })
      expect(Object.keys(presetsInFile())).toEqual(['Soft land', 'Card pop'])

      await handle(putSettings({easePresets: {'Soft land': null}}))
      expect(presetsInFile()).toEqual({'Card pop': card})
    })

    it('removes the block when the last preset is deleted', async () => {
      writeConfig(
        '{\n  "projects": {\n    "home": "src/state/home.json"\n  }\n}\n',
      )
      const handle = createDevStateHandler({cwd: root})
      const before = readConfig()
      await handle(putSettings({easePresets: {Pop: card}}))
      await handle(putSettings({easePresets: {Pop: null}}))
      expect(readConfig()).toBe(before)
    })

    it('deletes every preset with null, and keeps other settings', async () => {
      const handle = createDevStateHandler({cwd: root})
      await handle(putSettings({numberPrecision: 2, easePresets: {a: card}}))
      await handle(putSettings({easePresets: null}))
      expect(JSON.parse(readConfig()).settings).toEqual({numberPrecision: 2})
    })

    it('keeps both when two saves add different names', async () => {
      const handle = createDevStateHandler({cwd: root})
      await handle(putSettings({easePresets: {One: soft}}))
      await handle(putSettings({easePresets: {Two: card}}))
      expect(presetsInFile()).toEqual({One: soft, Two: card})
    })

    it('handles names that are also Object keys', async () => {
      const handle = createDevStateHandler({cwd: root})
      await handle(putSettings({easePresets: {constructor: soft}}))
      expect(presetsInFile()).toEqual({constructor: soft})
      await handle(putSettings({easePresets: {constructor: null}}))
      expect(presetsInFile()).toBeUndefined()
    })

    it('writes each preset on one line and the rest as usual', async () => {
      writeConfig(
        [
          '{',
          '\t"projects": {',
          '\t\t"home": "src/state/home.json"',
          '\t}',
          '}',
          '',
        ].join('\n'),
      )
      const handle = createDevStateHandler({cwd: root})
      await handle(
        putSettings({
          easePresets: {
            'Soft land': soft,
            'Card pop': card,
            Drop: {type: 'bounce', count: 3, height: 0.5},
          },
        }),
      )
      expect(readConfig()).toBe(
        [
          '{',
          '\t"projects": {',
          '\t\t"home": "src/state/home.json"',
          '\t},',
          '\t"settings": {',
          '\t\t"easePresets": {',
          '\t\t\t"Soft land": [0.2, 0.9, 0.3, 1.1],',
          '\t\t\t"Card pop": {"type": "spring", "bounce": 0.4},',
          '\t\t\t"Drop": {"type": "bounce", "count": 3, "height": 0.5}',
          '\t\t}',
          '\t}',
          '}',
          '',
        ].join('\n'),
      )
    })

    it('keeps the file byte for byte when it is already formatted so', async () => {
      const text = [
        '{',
        '  "projects": {',
        '    "home": "src/state/home.json"',
        '  },',
        '  "settings": {',
        '    "easePresets": {',
        '      "Soft land": [0.2, 0.9, 0.3, 1.1]',
        '    }',
        '  }',
        '}',
        '',
      ].join('\r\n')
      writeConfig(text)
      const handle = createDevStateHandler({cwd: root})
      await handle(putSettings({easePresets: {'Soft land': soft}}))
      expect(readConfig()).toBe(text)

      await handle(putSettings({easePresets: {Pop: card}}))
      expect(readConfig()).toBe(
        text.replace(
          '1.1]',
          '1.1],\r\n      "Pop": {"type": "spring", "bounce": 0.4}',
        ),
      )
    })

    it('loads the good presets and reports the bad ones', async () => {
      writeConfig(
        JSON.stringify({
          projects: {home: 'src/state/home.json'},
          settings: {
            numberPrecision: 4,
            easePresets: {
              Good: soft,
              'Bad x': [2, 0, 0.5, 1],
              'Bad spring': {type: 'spring', bounce: 1},
              Extra: {type: 'spring', bounce: 0.2, mass: 3},
              [' padded ']: soft,
            },
          },
        }),
      )
      const handle = createDevStateHandler({cwd: root})
      const body = await (await handle(req('/health'))).json()
      expect(body.settings).toEqual({
        numberPrecision: 4,
        easePresets: {Good: soft},
      })
      expect(body.settingsError).toMatch(/Bad x/)
      expect(body.settingsError).toMatch(/Bad spring/)
      expect(body.settingsError).toMatch(/Extra/)
      expect(body.settingsError).toMatch(/ padded /)
    })

    it('ignores easePresets that isn’t an object', async () => {
      writeConfig(
        JSON.stringify({
          projects: {home: 'src/state/home.json'},
          settings: {easePresets: [soft]},
        }),
      )
      const handle = createDevStateHandler({cwd: root})
      const body = await (await handle(req('/health'))).json()
      expect(body.settings).toEqual({})
      expect(body.settingsError).toMatch(/easePresets must be an object/)
    })

    it.each([
      ['a bad bezier', {Bad: [1.5, 0, 0.5, 1]}],
      ['a bezier of the wrong length', {Bad: [0, 0, 1]}],
      ['a spring that bounces too much', {Bad: {type: 'spring', bounce: 1}}],
      [
        'a bounce with a fractional count',
        {Bad: {type: 'bounce', count: 1.5, height: 0.5}},
      ],
      [
        'a bounce of height 0.96',
        {Bad: {type: 'bounce', count: 2, height: 0.96}},
      ],
      ['an unknown type', {Bad: {type: 'elastic'}}],
      ['an empty name', {'': soft}],
      ['a name with spaces at the ends', {' Bad': soft}],
      ['a name with a line break', {'a\nb': soft}],
      ['a name that is too long', {['x'.repeat(41)]: soft}],
      ['__proto__', '{"easePresets": {"__proto__": [0, 0, 1, 1]}}'],
      ['an array of presets', [soft]],
    ])('refuses %s', async (_name, presets) => {
      const before = readConfig()
      const handle = createDevStateHandler({cwd: root})
      const res = await handle(
        putSettings(
          typeof presets === 'string'
            ? presets
            : {numberPrecision: 2, easePresets: presets},
        ),
      )
      expect(res.status).toBe(400)
      expect(await res.json()).toMatchObject({message: expect.any(String)})
      expect(readConfig()).toBe(before)
    })

    it('names the bad preset in the refusal', async () => {
      const handle = createDevStateHandler({cwd: root})
      const res = await handle(
        putSettings({easePresets: {Fine: soft, Broken: [5, 0, 0, 0]}}),
      )
      expect((await res.json()).message).toMatch(/Broken/)
    })
  })

  it.each([
    ['a value of the wrong type', {numberPrecision: '3'}],
    ['a value out of range', {numberPrecision: 99}],
    ['a colour that isn’t hex', {accentHex: 'red'}],
    ['a preview size without a height', {previewSizes: {Phone: {width: 390}}}],
    [
      'a preview size out of range',
      {previewSizes: {Phone: {width: 390, height: 9}}},
    ],
    ['an unknown setting', {projects: {home: '../../evil.json'}}],
    ['a valid setting next to a bad one', {numberPrecision: 2, nope: 1}],
    ['an inherited key', '{"__proto__": {"accentHex": "#ffffff"}}'],
    ['constructor', {constructor: 1}],
    ['an array', []],
    ['nothing', {}],
    ['null', 'null'],
    ['text that isn’t JSON', 'nope'],
  ])('refuses %s', async (_name, body) => {
    const before = readConfig()
    const handle = createDevStateHandler({cwd: root})
    const res = await handle(putSettings(body))
    expect(res.status).toBe(400)
    expect(readConfig()).toBe(before)
  })

  it('refuses other methods, other sites, and bodies too large', async () => {
    const before = readConfig()
    const handle = createDevStateHandler({cwd: root})
    const change = {numberPrecision: 2}
    expect((await handle(putSettings(change, {method: 'POST'}))).status).toBe(
      405,
    )
    expect(
      (
        await handle(
          putSettings(change, {headers: {origin: 'https://evil.example'}}),
        )
      ).status,
    ).toBe(403)
    expect(
      (await handle(putSettings({accentHex: 'x'.repeat(5000)}))).status,
    ).toBe(413)
    expect(readConfig()).toBe(before)
  })

  it('can’t write when the config is set in code', async () => {
    const before = readConfig()
    const handle = createDevStateHandler({
      cwd: root,
      config: {projects: {home: 'src/state/home.json'}},
    })
    const health = await (await handle(req('/health'))).json()
    expect(health.settingsWritable).toBe(false)
    expect((await handle(putSettings({numberPrecision: 2}))).status).toBe(409)
    expect(readConfig()).toBe(before)
  })
})

describe('backstageDevServer (Vite)', () => {
  it('suppresses the hot update for a file it just wrote', async () => {
    const plugin = backstageDevServer()
    let middleware!: NodeMiddleware
    plugin.configureServer({
      middlewares: {use: (fn) => (middleware = fn)},
      config: {root},
    })
    expect(plugin.apply).toBe('serve')

    const server = http.createServer(
      (rq: http.IncomingMessage, rs: http.ServerResponse) => middleware(rq, rs),
    )
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const {port} = server.address() as AddressInfo
    try {
      await fetch(`http://127.0.0.1:${port}/__backstage/state/home`, {
        method: 'PUT',
        headers: {'x-backstage-dev': '1'},
        body: JSON.stringify(state('r1')),
      })
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }

    expect(plugin.handleHotUpdate({file: stateFile()})).toEqual([])
    // Only once: a later edit by hand reloads as usual.
    expect(plugin.handleHotUpdate({file: stateFile()})).toBeUndefined()
  })
})
