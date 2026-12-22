import fs from 'fs'
import path from 'path'
import {stringifyProjectState as sharedStringify} from '@unseenco/backstage-shared/utils/stringifyProjectState'
import {stringifyProjectState} from './stringifyProjectState'

const demos = path.join(__dirname, '../../playground/src/shared')
const stateFiles = fs
  .readdirSync(demos)
  .map((demo) => path.join(demos, demo, 'state.json'))
  .filter((file) => fs.existsSync(file))

describe('stringifyProjectState', () => {
  test('puts each keyframe on one line and indents the rest', () => {
    const keyframe = {id: 'a', position: 0, handles: [0.5, 1, 0.5, 0], value: 1}
    expect(
      stringifyProjectState({
        track: {keyframes: [keyframe, {...keyframe, id: 'b'}]},
        empty: {keyframes: [], list: [], map: {}},
        revisionHistory: ['r1'],
        skipped: undefined,
      }),
    ).toBe(`{
  "track": {
    "keyframes": [
      {"id":"a","position":0,"handles":[0.5,1,0.5,0],"value":1},
      {"id":"b","position":0,"handles":[0.5,1,0.5,0],"value":1}
    ]
  },
  "empty": {
    "keyframes": [],
    "list": [],
    "map": {}
  },
  "revisionHistory": [
    "r1"
  ]
}`)
  })

  test('parses back to the same state, key order included', () => {
    expect(stateFiles.length).toBeGreaterThan(0)
    for (const file of stateFiles) {
      const state = JSON.parse(fs.readFileSync(file, 'utf8'))
      const text = stringifyProjectState(state)
      expect(JSON.stringify(JSON.parse(text))).toBe(JSON.stringify(state))
      expect(sharedStringify(state)).toBe(text)
    }
  })

  test('keeps a prop that happens to be called keyframes', () => {
    const odd = {keyframes: {keyframes: [1, 'two', null, [3]]}}
    expect(JSON.parse(stringifyProjectState(odd))).toEqual(odd)
  })
})
