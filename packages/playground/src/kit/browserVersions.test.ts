import {browserVersionsProvider} from './browserVersions'

const state = (revision: string) => ({
  sheetsById: {},
  revisionHistory: [revision],
  definitionVersion: '0.4.0',
})

function setup() {
  const items = new Map<string, string>()
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  }
  const open = () =>
    browserVersionsProvider({
      key: 'versions',
      projectId: 'Page',
      baseState: state('base'),
      samples: [
        {
          label: 'Sample',
          note: 'n',
          hoursAgo: 1,
          state: state('sample'),
          summary: {changed: 1, sheets: ['A']},
        },
      ],
      storage: () => storage,
    })
  const labels = async () =>
    (await open().list('Page')).items.map((v) => v.label)
  return {open, labels, storage}
}

const save = {
  label: 'Mine',
  author: {name: 'You'},
  state: state('mine'),
  baseState: state('base'),
}

describe('browserVersionsProvider', () => {
  it('starts with the samples and keeps changes across reloads', async () => {
    const {open, labels} = setup()
    expect(await labels()).toEqual(['Sample'])
    const {id} = await open().save('Page', save)
    expect(await labels()).toEqual(['Mine', 'Sample'])
    await open().update('Page', id, {label: 'Renamed'})
    expect((await open().get('Page', id)).state).toEqual(state('mine'))
    await open().remove('Page', 'sample-1')
    expect(await labels()).toEqual(['Renamed'])
    await open().restore('Page', 'sample-1')
    expect(await labels()).toEqual(['Renamed', 'Sample'])
  })

  it('does not bring samples back once they are deleted', async () => {
    const {open, labels} = setup()
    await open().remove('Page', 'sample-1')
    expect(await labels()).toEqual([])
  })

  it('says so when the browser has no room', async () => {
    const {open, storage} = setup()
    storage.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    await expect(open().save('Page', save)).rejects.toThrow('no room')
  })
})
