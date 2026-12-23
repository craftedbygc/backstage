import {listChangedProps} from './changedProps'
import {
  buildChangeTree,
  describeTrackChange,
  filterChanges,
  flattenTree,
  groupKeysOf,
  listUnsavedChanges,
  revertChangesInState,
  summarizeTrackChange,
} from './unsavedChanges'

const kf = (id: string, position: number, value: unknown = 0) => ({
  id,
  position,
  value,
  handles: [0.5, 1, 0.5, 0],
  connectedRight: true,
})
const track = (keyframes: unknown[]) => ({
  type: 'BasicKeyframedTrack',
  keyframes,
})
const sequenced = (
  byObject: Record<string, Record<string, unknown>>,
  length = 10,
) => ({
  type: 'PositionalSequence',
  length,
  subUnitsPerUnit: 30,
  tracksByObject: Object.fromEntries(
    Object.entries(byObject).map(([objectKey, tracks]) => [
      objectKey,
      {
        trackIdByPropPath: Object.fromEntries(
          Object.keys(tracks).map((p) => [
            JSON.stringify(p.split('.')),
            `${objectKey}:${p}`,
          ]),
        ),
        trackData: Object.fromEntries(
          Object.entries(tracks).map(([p, t]) => [`${objectKey}:${p}`, t]),
        ),
      },
    ]),
  ),
})

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

describe('listUnsavedChanges', () => {
  test('lists each project’s changes with ids and raw values', () => {
    const base = {
      sheetsById: {
        S: {staticOverrides: {byObject: {Box: {x: 1}}}},
      },
    }
    const state = {
      sheetsById: {
        S: {staticOverrides: {byObject: {Box: {x: 2, y: 3}}}},
      },
    }
    const changes = listUnsavedChanges([
      {projectId: 'P', baseState: base, state},
    ])
    expect(changes.map((c) => [c.objectKey, c.path, c.from, c.to])).toEqual([
      ['Box', 'x', '1', '2'],
      ['Box', 'y', '—', '3'],
    ])
    expect(new Set(changes.map((c) => c.id)).size).toBe(2)
    expect(changes[1].raw).toEqual({
      before: undefined,
      after: 3,
      propPath: ['y'],
      locations: [
        {type: 'value', path: ['staticOverrides', 'byObject', 'Box', 'y']},
      ],
    })
  })

  test('a sequenced prop that also changed statically keeps both locations', () => {
    const base = {
      sheetsById: {
        S: {
          staticOverrides: {byObject: {}},
          sequence: sequenced({Box: {x: track([kf('a', 0)])}}),
        },
      },
    }
    const state = {
      sheetsById: {
        S: {
          staticOverrides: {byObject: {Box: {x: 5}}},
          sequence: sequenced({Box: {x: track([kf('a', 0), kf('b', 1)])}}),
        },
      },
    }
    const [change] = listUnsavedChanges([
      {projectId: 'P', baseState: base, state},
    ])
    expect(change.kind).toBe('keyframes')
    expect(change.raw.locations).toEqual([
      {type: 'value', path: ['staticOverrides', 'byObject', 'Box', 'x']},
      {
        type: 'track',
        sequencePath: ['sequence'],
        objectKey: 'Box',
        propPath: ['x'],
      },
    ])
  })

  test('raw is only there when asked for', () => {
    const state = {sheetsById: {S: {staticOverrides: {byObject: {B: {x: 1}}}}}}
    expect(listChangedProps(undefined, state)[0]).not.toHaveProperty('raw')
  })
})

describe('summarizeTrackChange', () => {
  test('matches keyframes by id, then by time', () => {
    const before = track([kf('a', 0), kf('b', 1), kf('c', 2), kf('d', 3)])
    const after = track([
      kf('a', 0), // same
      kf('b', 1.5), // moved
      kf('c', 2, 9), // edited
      // d removed
      kf('x', 4), // added
      kf('y', 5), // added
    ])
    const s = summarizeTrackChange(before, after)
    expect(s).toMatchObject({added: 2, removed: 1, moved: 1, changed: 1})
    expect(describeTrackChange(s)).toBe(
      '2 keyframes added · 1 removed · 1 moved · 1 edited',
    )
  })

  test('a recreated track (new ids) matches by time', () => {
    const s = summarizeTrackChange(
      track([kf('a', 0), kf('b', 1)]),
      track([kf('p', 0), kf('q', 1, 4), kf('r', 2)]),
    )
    expect(s).toMatchObject({added: 1, removed: 0, moved: 0, changed: 1})
  })

  test('newly sequenced and unsequenced props', () => {
    const t = track([kf('a', 0), kf('b', 1), kf('c', 2)])
    expect(describeTrackChange(summarizeTrackChange(undefined, t))).toBe(
      'Sequenced · 3 keyframes',
    )
    expect(describeTrackChange(summarizeTrackChange(t, undefined))).toBe(
      'No longer sequenced',
    )
    expect(
      describeTrackChange(summarizeTrackChange(track([kf('a', 0)]), t)),
    ).toBe('2 keyframes added')
  })
})

describe('tree', () => {
  const state = (projects: Record<string, unknown>) =>
    Object.entries(projects).map(([projectId, sheetsById]) => ({
      projectId,
      baseState: {sheetsById: {}},
      state: {sheetsById},
    }))
  const changes = listUnsavedChanges(
    state({
      P: {
        Home: {
          staticOverrides: {
            byObject: {Hero: {x: 1, y: 2}, Logo: {opacity: 0.5}},
          },
          sequence: {length: 12},
        },
        About: {staticOverrides: {byObject: {Hero: {x: 3}}}},
      },
      Q: {Main: {staticOverrides: {byObject: {Box: {x: 1}}}}},
    }),
  )

  test('groups project › sheet › object with counts', () => {
    const tree = buildChangeTree(changes, {showProjects: true})
    const lines = flattenTree(tree).map(
      ({node, depth}) => `${'  '.repeat(depth)}${node.label} ${node.count}`,
    )
    expect(lines).toEqual([
      'P 5',
      '  About 1',
      '    Hero 1',
      '  Home 4',
      '    Sheet settings 1',
      '    Hero 2',
      '    Logo 1',
      'Q 1',
      '  Main 1',
      '    Box 1',
    ])
  })

  test('one project: sheets are the roots', () => {
    const one = changes.filter((c) => c.projectId === 'P')
    const tree = buildChangeTree(one, {showProjects: false})
    expect(tree.map((n) => [n.level, n.label])).toEqual([
      ['sheet', 'About'],
      ['sheet', 'Home'],
    ])
  })

  test('collapsed nodes hide their children', () => {
    const tree = buildChangeTree(changes, {showProjects: true})
    const open = flattenTree(tree, (n) => n.level !== 'sheet')
    expect(open.map((r) => r.node.label)).toEqual([
      'P',
      'About',
      'Home',
      'Q',
      'Main',
    ])
  })

  test('a node key matches the changes under it', () => {
    const [home] = buildChangeTree(changes, {showProjects: false}).filter(
      (n) => n.label === 'Home',
    )
    const under = changes.filter((c) => groupKeysOf(c).includes(home.key))
    expect(under).toHaveLength(4)
    // Sheet settings and an object named like it don't share a key.
    expect(home.children.map((n) => n.key)).toHaveLength(3)
  })

  test('filters by every word, across names and values', () => {
    expect(filterChanges(changes, 'hero x').map((c) => c.sheetId)).toEqual([
      'About',
      'Home',
    ])
    expect(filterChanges(changes, 'LOGO 0.5')).toHaveLength(1)
    expect(filterChanges(changes, '  ')).toBe(changes)
    expect(filterChanges(changes, 'nothing-matches')).toEqual([])
  })
})

describe('revertChangesInState', () => {
  const base = {
    sheetsById: {
      S: {
        staticOverrides: {byObject: {Box: {x: 1, pos: {y: 2}}}},
        sequence: sequenced({
          Box: {opacity: track([kf('a', 0)]), scale: track([kf('s', 0)])},
        }),
      },
    },
  }
  const edited = () => {
    const s = clone(base) as any
    s.sheetsById.S.staticOverrides.byObject.Box.x = 5
    s.sheetsById.S.staticOverrides.byObject.Box.pos.y = 7
    // A new override with no saved one.
    s.sheetsById.S.staticOverrides.byObject.Other = {z: 1}
    s.sheetsById.S.sequence.length = 20
    // A keyframe added, a new track, a removed track.
    const box = s.sheetsById.S.sequence.tracksByObject.Box
    box.trackData['Box:opacity'].keyframes.push(kf('b', 1))
    box.trackIdByPropPath['["rotate"]'] = 'new'
    box.trackData.new = track([kf('r', 0)])
    delete box.trackIdByPropPath['["scale"]']
    delete box.trackData['Box:scale']
    return s
  }

  test('reverting everything gives the saved state back', () => {
    const draft = edited()
    const changes = listUnsavedChanges([
      {projectId: 'P', baseState: base, state: draft},
    ])
    expect(changes).toHaveLength(7)
    revertChangesInState(draft, base, changes)
    expect(listChangedProps(base, draft)).toEqual([])
    expect(draft).toEqual(base)
  })

  test('reverting some changes leaves the rest', () => {
    const draft = edited()
    const changes = listUnsavedChanges([
      {projectId: 'P', baseState: base, state: draft},
    ])
    const picked = changes.filter(
      (c) => c.path === 'z' || c.path === 'opacity' || c.path === 'scale',
    )
    expect(picked).toHaveLength(3)
    revertChangesInState(draft, base, picked)
    expect(listChangedProps(base, draft).map((c) => c.path)).toEqual([
      'sequence.length',
      'pos.y',
      'rotate',
      'x',
    ])
    // The emptied object is gone, as in the saved state.
    expect(draft.sheetsById.S.staticOverrides.byObject).not.toHaveProperty(
      'Other',
    )
  })

  test('reverts a prop sequenced since the save, static value included', () => {
    const state = {
      sheetsById: {
        S: {
          staticOverrides: {byObject: {Box: {x: 5}}},
          sequence: sequenced({Box: {x: track([kf('a', 0)])}}),
        },
      },
    }
    const saved = {
      sheetsById: {S: {staticOverrides: {byObject: {Box: {x: 1}}}}},
    }
    const draft = clone(state)
    revertChangesInState(
      draft,
      saved,
      listUnsavedChanges([{projectId: 'P', baseState: saved, state: draft}]),
    )
    expect(listChangedProps(saved, draft)).toEqual([])
  })

  test('reverts a prop in one variant, leaving the others', () => {
    const at = (desktop: number, mobile: number) => ({
      sheetsById: {
        S: {
          staticOverrides: {byObject: {}},
          sequencesById: {
            default: sequenced({Box: {x: track([kf('a', desktop)])}}),
            mobile: sequenced({Box: {x: track([kf('a', mobile)])}}),
          },
        },
      },
    })
    const saved = at(0, 0)
    const draft = at(1, 2)
    const changes = listUnsavedChanges([
      {projectId: 'P', baseState: saved, state: draft},
    ])
    expect(changes.map((c) => c.path)).toEqual(['[mobile].x', 'x'])
    expect(new Set(changes.map((c) => c.id)).size).toBe(2)

    revertChangesInState(draft, saved, [changes[0]])
    expect(draft).toEqual(at(1, 0))
  })

  test('brings back a removed sheet’s values', () => {
    const draft = {sheetsById: {}} as {sheetsById: Record<string, unknown>}
    revertChangesInState(
      draft,
      base,
      listUnsavedChanges([{projectId: 'P', baseState: base, state: draft}]),
    )
    expect(listChangedProps(base, draft)).toEqual([])
  })
})

describe('GSAP clips that no prop path links to', () => {
  const clip = (start: number) => ({
    type: 'GsapClipTrack',
    gsapAnimationId: 'panel',
    start,
    duration: 1,
  })
  const withClips = (clips: Record<string, unknown>) => ({
    sheetsById: {
      S: {
        sequencesById: {
          default: {
            type: 'PositionalSequence',
            length: 5,
            subUnitsPerUnit: 30,
            tracksByObject: {GSAP: {trackIdByPropPath: {}, trackData: clips}},
          },
        },
      },
    },
  })
  const revertAll = (base: unknown, state: any) => {
    const changes = listUnsavedChanges([
      {projectId: 'P', baseState: base, state},
    ])
    revertChangesInState(state, base as any, changes)
    return {changes, state}
  }

  test('moved, added and removed clips are reverted', () => {
    const base = withClips({c1: clip(0), c2: clip(1)})
    const draft = withClips({c1: clip(2), c3: clip(3)})
    const {changes} = revertAll(base, draft)
    expect(changes.map((c) => c.kind)).toEqual(['clip', 'clip', 'clip'])
    expect(draft).toEqual(base)
  })

  test('a clip comes back after its sequence was deleted', () => {
    const base = withClips({c1: clip(0)})
    const draft: any = withClips({c1: clip(0)})
    delete draft.sheetsById.S.sequencesById.default
    const {state} = revertAll(base, draft)
    expect(state).toEqual({
      sheetsById: {
        S: {
          sequencesById: {
            default: {
              ...(base.sheetsById.S.sequencesById.default as object),
              tracksByObject: {
                GSAP: {trackIdByPropPath: {}, trackData: {c1: clip(0)}},
              },
            },
          },
        },
      },
    })
  })
})

describe('objects made in Studio', () => {
  const key = 'Sticker / Star'
  const without = {
    sheetsById: {S: {staticOverrides: {byObject: {Box: {x: 1}}}}},
  }
  const withStar = {
    sheetsById: {
      S: {
        createdObjects: {[key]: {factory: 'Sticker'}},
        staticOverrides: {byObject: {Box: {x: 1}, [key]: {x: 40}}},
        sequencesById: {
          default: sequenced({[key]: {y: track([kf('a', 0)])}}),
        },
      },
    },
  }
  const list = (baseState: object, state: object) =>
    listUnsavedChanges([{projectId: 'P', baseState, state}])

  test('a new one is listed with its values, and reverted whole', () => {
    const changes = list(without, withStar)
    expect(
      changes
        .filter((c) => c.objectKey === key)
        .map((c) => [c.kind, c.path, c.from, c.to]),
    ).toEqual([
      ['created', '(object)', '—', 'Sticker'],
      ['value', 'x', '—', '40'],
      ['keyframes', 'y', '—', '1 key'],
    ])
    const draft = clone(withStar) as any
    revertChangesInState(
      draft,
      without,
      changes.filter((c) => c.kind === 'created'),
    )
    expect(JSON.stringify(draft)).not.toContain('Star')
    expect(draft.sheetsById.S.createdObjects).toBeUndefined()
  })

  test('a deleted one is one change, and reverting restores everything', () => {
    const deleted = clone(withStar) as any
    delete deleted.sheetsById.S.createdObjects
    delete deleted.sheetsById.S.staticOverrides.byObject[key]
    delete deleted.sheetsById.S.sequencesById.default.tracksByObject[key]
    const changes = list(withStar, deleted)
    expect(changes.map((c) => [c.kind, c.from, c.to])).toEqual([
      ['created', 'Sticker', '—'],
    ])
    revertChangesInState(deleted, withStar, changes)
    expect(deleted).toEqual(withStar)
  })
})
