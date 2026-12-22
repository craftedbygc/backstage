import fs from 'fs'
import os from 'os'
import path from 'path'
import http from 'http'
import type {AddressInfo} from 'net'
import {createDevStateMiddleware} from './node'
import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  checkDevServer,
  devServerStatus,
  readProjectStateFile,
  setDevServerOption,
  writeProjectStateFile,
} from '@unseenco/backstage/studio/devServer/devServerClient'

const state = (revision: string) =>
  ({
    sheetsById: {},
    revisionHistory: [revision],
    definitionVersion: '0.4.0',
  }) as unknown as OnDiskState

// Studio's client against this server, end to end over HTTP.
describe('Studio dev server client ↔ dev server', () => {
  let root: string
  let server: http.Server
  let url: string

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-studio-dev-'))
    fs.writeFileSync(
      path.join(root, 'backstage.config.json'),
      JSON.stringify({projects: {home: 'home.json'}}),
    )
    const middleware = createDevStateMiddleware({cwd: root})
    server = http.createServer(
      (req: http.IncomingMessage, res: http.ServerResponse) =>
        middleware(req, res),
    )
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    url = `http://127.0.0.1:${
      (server.address() as AddressInfo).port
    }/__backstage`
  })

  afterEach(async () => {
    setDevServerOption(undefined)
    await new Promise((resolve) => server.close(resolve))
    fs.rmSync(root, {recursive: true, force: true})
  })

  it('finds the configured server and its projects', async () => {
    setDevServerOption({url})
    const status = await checkDevServer()
    expect(status).toEqual({
      state: 'connected',
      url,
      projects: ['home'],
      configError: undefined,
      revisions: {home: null},
      bridge: false,
      files: {home: 'home.json'},
      settings: {},
      settingsWritable: true,
      settingsError: undefined,
    })
    expect(devServerStatus.get().state).toBe('connected')
  })

  it('reports absent when nothing answers', async () => {
    setDevServerOption({url: 'http://127.0.0.1:1/__backstage'})
    expect((await checkDevServer()).state).toBe('absent')
  })

  it('is disabled with devServer: false', async () => {
    setDevServerOption(false)
    expect((await checkDevServer()).state).toBe('disabled')
  })

  it('writes state, then reports a file changed on disk', async () => {
    setDevServerOption({url})
    const first = await writeProjectStateFile(url, 'home', state('r1'))
    expect(first).toMatchObject({type: 'saved', result: {path: 'home.json'}})

    fs.writeFileSync(path.join(root, 'home.json'), JSON.stringify(state('git')))
    const second = await writeProjectStateFile(url, 'home', state('r2'), {
      expectRevision: 'r1',
    })
    expect(second).toEqual({type: 'changedOnDisk', revisionOnDisk: 'git'})
  })

  it('sees a file change on disk in the next check, and reads the file', async () => {
    setDevServerOption({url})
    await writeProjectStateFile(url, 'home', state('r1'))
    await checkDevServer()
    expect(devServerStatus.get()).toMatchObject({revisions: {home: 'r1'}})

    fs.writeFileSync(
      path.join(root, 'home.json'),
      JSON.stringify(state('from-git')),
    )
    await checkDevServer()
    expect(devServerStatus.get()).toMatchObject({
      revisions: {home: 'from-git'},
    })
    const read = await readProjectStateFile(url, 'home')
    expect(read.ok && read.state.revisionHistory).toEqual(['from-git'])
  })

  it('explains unknown projects', async () => {
    setDevServerOption({url})
    const res = await writeProjectStateFile(url, 'nope', state('r1'))
    expect(res.type).toBe('failed')
    expect(res.type === 'failed' && res.message).toMatch(/nope/)
  })
})
