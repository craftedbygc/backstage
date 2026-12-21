import {
  buildChangeTreeFrom,
  flattenTree,
  initiallyCollapsed,
  objectSteps,
} from './changeTree'
import {
  buildChangeTree,
  groupKeysOf,
  listUnsavedChanges,
} from './unsavedChanges'

const lines = (tree: ReturnType<typeof buildChangeTreeFrom>) =>
  flattenTree(tree).map(
    ({node, depth}) =>
      `${'  '.repeat(depth)}${node.label} ${node.level} ${node.count}`,
  )

test('object keys nest in folders, as the outline shows them', () => {
  expect(objectSteps(['S'], 'Hero / Text/ Title').map((s) => s.label)).toEqual([
    'Hero',
    'Text',
    'Title',
  ])
  expect(objectSteps(['S'], 'Box').map((s) => s.level)).toEqual(['object'])
  expect(objectSteps(['S'], undefined)[0].label).toBe('Sheet settings')
})

test('a folder and an object of the same name are different groups', () => {
  const [folder] = objectSteps(['S'], 'Box / 0')
  const [object] = objectSteps(['S'], 'Box')
  expect(folder.key).not.toBe(object.key)
})

describe('the unsaved changes tree', () => {
  const changes = listUnsavedChanges([
    {
      projectId: 'P',
      baseState: {sheetsById: {}},
      state: {
        sheetsById: {
          Home: {
            staticOverrides: {
              byObject: {
                'Hero / Title': {x: 1, y: 2},
                'Hero / Image': {x: 1},
                'Hero / Text / Body': {x: 1},
                Logo: {x: 1},
              },
            },
          },
        },
      },
    },
  ])

  test('groups sheet › folders › object with counts', () => {
    expect(lines(buildChangeTree(changes, {showProjects: false}))).toEqual([
      'Home sheet 5',
      '  Hero folder 4',
      '    Image object 1',
      '    Text folder 1',
      '      Body object 1',
      '    Title object 2',
      '  Logo object 1',
    ])
  })

  test('a folder’s key matches every change under it', () => {
    const [home] = buildChangeTree(changes, {showProjects: false})
    const hero = home.children[0]
    expect(
      changes.filter((c) => groupKeysOf(c).includes(hero.key)),
    ).toHaveLength(4)
  })
})

describe('initiallyCollapsed', () => {
  const tree = (sheets: number, objects: number) =>
    buildChangeTreeFrom(
      Array.from({length: sheets * objects}, (_, i) => ({
        sheet: `S${Math.floor(i / objects)}`,
        object: `Folder / ${i % objects}`,
      })),
      (c) => [
        {key: c.sheet, label: c.sheet, level: 'sheet' as const},
        ...objectSteps([c.sheet], c.object),
      ],
    )

  test('a short tree starts open', () => {
    expect(initiallyCollapsed(tree(2, 5)).size).toBe(0)
  })

  test('a long tree with several sheets starts with sheets closed', () => {
    const t = tree(2, 30)
    expect([...initiallyCollapsed(t)]).toEqual(t.map((n) => n.key))
  })

  test('a long tree with one sheet starts with its folders closed', () => {
    const t = tree(1, 60)
    const closed = initiallyCollapsed(t)
    expect([...closed]).toEqual([t[0].children[0].key])
    expect(flattenTree(t, (n) => !closed.has(n.key))).toHaveLength(2)
  })
})

test('flags bubble up to every group above', () => {
  const t = buildChangeTreeFrom(
    [
      {o: 'A / x', bad: false},
      {o: 'A / y', bad: true},
      {o: 'B', bad: false},
    ],
    (c) => objectSteps(['S'], c.o),
    (c) => c.bad,
  )
  expect(
    flattenTree(t).map(({node}) => `${node.label}:${node.flagged}`),
  ).toEqual(['A:true', 'x:false', 'y:true', 'B:false'])
})
