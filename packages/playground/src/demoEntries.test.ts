import fs from 'fs'
import path from 'path'
import {parseDemoHtml, readDemoEntries} from '../devEnv/demoEntries'
import {DEMO_GROUPS} from './home/demoList'

const sharedDir = path.join(__dirname, 'shared')
const guideDir = path.join(__dirname, '../../../docs/guide')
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

  test('a personal demo needs no metadata', () => {
    expect(
      parseDemoHtml('<title>Untitled</title>', {
        folder: 'personal',
        name: 'wip',
      }),
    ).toMatchObject({title: 'wip', group: 'Personal', description: ''})
  })
})
