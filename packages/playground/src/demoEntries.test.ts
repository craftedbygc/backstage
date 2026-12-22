import fs from 'fs'
import path from 'path'
import {parseDemoHtml, readDemoEntries} from '../devEnv/demoEntries'
import {DEMO_GROUPS} from './home/demoList'

const sharedDir = path.join(__dirname, 'shared')
const guideDir = path.join(__dirname, '../../../docs/guide')
const config = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../backstage.config.json'), 'utf-8'),
)
const demos = readDemoEntries(
  'shared',
  fs
    .readdirSync(sharedDir)
    .map((name) => path.join(sharedDir, name, 'index.html'))
    .filter((file) => fs.existsSync(file)),
)

describe('playground demo metadata', () => {
  test.each(demos.map((demo) => [demo.name, demo] as const))(
    '%s has what the index page shows',
    (name, demo) => {
      // The URL matches the title: "Three.js scenes" is at /shared/threejs-scenes/.
      expect(name).toBe(
        demo.title.toLowerCase().replace(/\./g, '').replace(/\s+/g, '-'),
      )
      expect(demo.description).not.toBe('')
      expect(DEMO_GROUPS).toContain(demo.group)
      if (demo.docs) {
        const page = demo.docs.split('#')[0]
        const exists = [`${page}.md`, `${page}/index.md`].some((file) =>
          fs.existsSync(path.join(guideDir, file)),
        )
        expect({docs: demo.docs, exists}).toEqual({
          docs: demo.docs,
          exists: true,
        })
      }
      if (demo.group !== 'Internal') {
        const preview = path.join(sharedDir, name, 'preview.jpg')
        expect({name, preview: fs.existsSync(preview)}).toEqual({
          name,
          preview: true,
        })
      }
    },
  )

  // Versions are filed under the project id, and Studio's edits under a key
  // made from it, so a shared id would let one demo overwrite another.
  test.each(
    demos
      .filter((demo) => demo.group !== 'Internal')
      .map((demo) => [demo.name, demo] as const),
  )('%s is its own project, named after its title', (name, demo) => {
    const dir = path.join(sharedDir, name)
    const source = fs
      .readdirSync(dir)
      .filter((file) => /\.(ts|tsx|js)$/.test(file))
      .map((file) => fs.readFileSync(path.join(dir, file), 'utf-8'))
      .join('\n')
    // The id is either written in the call or in a PROJECT_ID constant.
    const constant = source.match(/\bPROJECT_ID = '([^']+)'/)?.[1]
    const ids = (call: string) =>
      Array.from(
        source.matchAll(
          new RegExp(`\\b${call}\\(\\s*(?:'([^']+)'|PROJECT_ID\\b)`, 'g'),
        ),
        (match) => match[1] ?? constant,
      )
    expect(ids('demoStudio')).toEqual([demo.title])
    expect(new Set(ids('getProject'))).toEqual(new Set([demo.title]))

    // Publish and Merge write the state file that the config names.
    if (!fs.existsSync(path.join(dir, 'state.json'))) return
    expect(config.projects).toHaveProperty(
      [demo.title],
      `src/shared/${name}/state.json`,
    )
  })

  test('the config names only files that exist', () => {
    const missing = Object.values<string>(config.projects).filter(
      (file) => !fs.existsSync(path.join(__dirname, '..', file)),
    )
    expect(missing).toEqual([])
  })

  test('a personal demo needs no metadata', () => {
    expect(
      parseDemoHtml('<title>Untitled</title>', {
        folder: 'personal',
        name: 'wip',
      }),
    ).toMatchObject({title: 'wip', group: 'Personal', description: ''})
  })
})
