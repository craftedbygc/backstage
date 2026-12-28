import type {OnDiskState} from '@unseenco/backstage/projects/store/storeTypes'
import {
  applyMerge,
  diff3,
  jsonEqual,
  normalizeState,
  pickAll,
  resetPicks,
  setPick,
  unresolvedCount,
} from './diff3'
import type {MergeChange, MergePlan} from './diff3'

type Json = Record<string, any>

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

const kf = (
  id: string,
  position: number,
  value: unknown,
  extra: Json = {},
) => ({
  id,
  position,
  value,
  handles: [0.5, 1, 0.5, 0],
  connectedRight: true,
  ...extra,
})

/** A GSAP clip as `addGsapClipTrack` creates it. */
const gsapClip = (animation: string, start: number, duration: number) => ({
  type: 'GsapClipTrack',
  gsapAnimationId: animation,
  start,
  duration,
  __debugName: `gsap:${animation}`,
  baselineTiming: {duration},
})

/** A state with one sheet `Home`: Title static props, a y track and a GSAP clip. */
function baseState(): Json {
  return {
    definitionVersion: '0.4.0',
    revisionHistory: ['r_base', 'r_older'],
    sheetsById: {
      Home: {
        staticOverrides: {
          byObject: {
            'Hero / Title': {opacity: 1, color: {r: 1, g: 1, b: 1, a: 1}},
            'Hero / Image': {scale: 1},
            Nav: {blur: 0},
          },
        },
        sequencesById: {
          default: {
            type: 'PositionalSequence',
            length: 3,
            subUnitsPerUnit: 30,
            tracksByObject: {
              'Hero / Title': {
                trackIdByPropPath: {'["y"]': 'track_y'},
                trackData: {
                  track_y: {
                    type: 'BasicKeyframedTrack',
                    keyframes: [kf('k1', 0, 0), kf('k2', 0.4, 100)],
                  },
                },
              },
              // As Studio saves a clip: in trackData, linked to no prop.
              GSAP: {
                trackIdByPropPath: {},
                trackData: {clip1: gsapClip('panel', 0.5, 1)},
              },
            },
          },
        },
      },
    },
  }
}

const s = (j: Json) => j as unknown as OnDiskState
const sheet = (j: Json) => j.sheetsById.Home
const title = (j: Json) => sheet(j).staticOverrides.byObject['Hero / Title']
const gsapTracks = (j: Json) =>
  sheet(j).sequencesById.default.tracksByObject.GSAP
/** The clips of the GSAP object, by animation id. */
const clipsOf = (j: Json, animation = 'panel') =>
  Object.values(gsapTracks(j).trackData).filter(
    (t: any) => t.gsapAnimationId === animation,
  ) as Json[]
const yTrack = (j: Json) =>
  sheet(j).sequencesById.default.tracksByObject['Hero / Title'].trackData
    .track_y

function plan(base: Json, theirs: Json, mine: Json): MergePlan {
  return diff3(s(base), s(theirs), s(mine))
}

function merged(p: MergePlan, base: Json, theirs: Json, mine: Json): Json {
  return applyMerge(p, s(base), s(theirs), s(mine), 'r_merged') as any
}

const byKind = (p: MergePlan, kind: MergeChange['kind']) =>
  p.changes.filter((c) => c.kind === kind)

test('no changes: empty plan, merge equals mine', () => {
  const b = baseState()
  const p = plan(b, clone(b), clone(b))
  expect(p).toEqual({changes: [], autoMerged: 0, conflicts: 0})
  const m = merged(p, b, b, b)
  expect(m.sheetsById).toEqual(b.sheetsById)
})

test('one-sided static changes merge automatically, both ways', () => {
  const b = baseState()
  const theirs = clone(b)
  title(theirs).opacity = 0.5
  const mine = clone(b)
  sheet(mine).staticOverrides.byObject['Hero / Image'].scale = 1.2

  const p = plan(b, theirs, mine)
  expect(p.conflicts).toBe(0)
  expect(p.autoMerged).toBe(2)
  expect(p.changes.map((c) => [c.path.objectKey, c.path.prop, c.side])).toEqual(
    [
      ['Hero / Image', ['scale'], 'mine'],
      ['Hero / Title', ['opacity'], 'theirs'],
    ],
  )
  const opacity = p.changes.find((c) => c.path.prop?.[0] === 'opacity')!
  expect(opacity).toMatchObject({
    kind: 'static',
    op: 'modify',
    base: 1,
    theirs: 0.5,
    mine: 1,
    pick: 'theirs',
    path: {sheetId: 'Home', variant: 'default'},
  })

  const m = merged(p, b, theirs, mine)
  expect(title(m).opacity).toBe(0.5)
  expect(sheet(m).staticOverrides.byObject['Hero / Image'].scale).toBe(1.2)
})

test('the same change on both sides is "same", not a conflict', () => {
  const b = baseState()
  const theirs = clone(b)
  sheet(theirs).staticOverrides.byObject.Nav.blur = 4
  const mine = clone(theirs)
  const p = plan(b, theirs, mine)
  expect(p.changes).toHaveLength(1)
  expect(p.changes[0]).toMatchObject({side: 'same', pick: 'theirs'})
  expect(p.conflicts).toBe(0)
})

test('different changes to one value conflict until picked', () => {
  const b = baseState()
  const theirs = clone(b)
  title(theirs).opacity = 0.2
  const mine = clone(b)
  title(mine).opacity = 0.8

  let p = plan(b, theirs, mine)
  expect(p.conflicts).toBe(1)
  expect(p.changes[0]).toMatchObject({
    side: 'conflict',
    pick: null,
    path: {prop: ['opacity']},
    base: 1,
    theirs: 0.2,
    mine: 0.8,
  })
  expect(unresolvedCount(p)).toBe(1)
  expect(() => merged(p, b, theirs, mine)).toThrow('Resolve every conflict')

  p = setPick(p, p.changes[0].id, 'theirs')
  expect(title(merged(p, b, theirs, mine)).opacity).toBe(0.2)
  p = setPick(p, p.changes[0].id, 'base')
  expect(title(merged(p, b, theirs, mine)).opacity).toBe(1)
  p = setPick(p, p.changes[0].id, 'mine')
  expect(title(merged(p, b, theirs, mine)).opacity).toBe(0.8)
})

test('a colour is one value, not four channels', () => {
  const b = baseState()
  const theirs = clone(b)
  title(theirs).color.r = 0.2
  const mine = clone(b)
  title(mine).color.g = 0.5

  let p = plan(b, theirs, mine)
  expect(p.changes).toHaveLength(1)
  expect(p.changes[0]).toMatchObject({
    side: 'conflict',
    path: {prop: ['color']},
    base: {r: 1, g: 1, b: 1, a: 1},
    theirs: {r: 0.2, g: 1, b: 1, a: 1},
    mine: {r: 1, g: 0.5, b: 1, a: 1},
  })
  p = setPick(p, p.changes[0].id, 'theirs')
  expect(title(merged(p, b, theirs, mine)).color).toEqual({
    r: 0.2,
    g: 1,
    b: 1,
    a: 1,
  })
})

test('added and removed props', () => {
  const b = baseState()
  const theirs = clone(b)
  title(theirs).letterSpacing = 2
  delete sheet(theirs).staticOverrides.byObject.Nav
  const mine = clone(b)

  const p = plan(b, theirs, mine)
  expect(p.changes.map((c) => [c.path.objectKey, c.op])).toEqual([
    ['Hero / Title', 'add'],
    ['Nav', 'remove'],
  ])
  const m = merged(p, b, theirs, mine)
  expect(title(m).letterSpacing).toBe(2)
  // The emptied object is pruned.
  expect(sheet(m).staticOverrides.byObject.Nav).toBeUndefined()
})

test('a plain value made compound on one side', () => {
  const b = baseState()
  title(b).shadow = 'none'
  const theirs = clone(b)
  title(theirs).shadow = {x: 1, y: 2}
  const mine = clone(b)
  const p = plan(b, theirs, mine)
  expect(p.conflicts).toBe(0)
  expect(title(merged(p, b, theirs, mine)).shadow).toEqual({x: 1, y: 2})

  // And back again.
  const p2 = plan(theirs, b, clone(theirs))
  expect(title(merged(p2, theirs, b, clone(theirs))).shadow).toBe('none')
})

test('keyframes merge by id; the same keyframe edited on both sides conflicts', () => {
  const b = baseState()
  const theirs = clone(b)
  yTrack(theirs).keyframes[1].value = 120 // k2 edited
  yTrack(theirs).keyframes.push(kf('k3', 1.2, 0)) // k3 added
  const mine = clone(b)
  yTrack(mine).keyframes[1].value = 80 // k2 edited differently
  yTrack(mine).keyframes[0].value = 10 // k1 edited, only here

  let p = plan(b, theirs, mine)
  const kfs = byKind(p, 'keyframe')
  expect(kfs.map((c) => [c.path.keyframeId, c.side, c.op])).toEqual([
    ['k1', 'mine', 'modify'],
    ['k2', 'conflict', 'modify'],
    ['k3', 'theirs', 'add'],
  ])
  expect(kfs[0].path).toMatchObject({
    sheetId: 'Home',
    variant: 'default',
    objectKey: 'Hero / Title',
    prop: ['y'],
  })
  p = setPick(p, kfs[1].id, 'theirs')
  const m = merged(p, b, theirs, mine)
  expect(yTrack(m).keyframes.map((k: Json) => [k.id, k.value])).toEqual([
    ['k1', 10],
    ['k2', 120],
    ['k3', 0],
  ])
})

test('a keyframe removed on one side and edited on the other conflicts', () => {
  const b = baseState()
  const theirs = clone(b)
  yTrack(theirs).keyframes[1].type = 'hold'
  const mine = clone(b)
  yTrack(mine).keyframes.splice(1, 1)
  const p = plan(b, theirs, mine)
  expect(p.changes).toHaveLength(1)
  expect(p.changes[0]).toMatchObject({kind: 'keyframe', side: 'conflict'})
  expect(p.changes[0].mine).toBeUndefined()
  const keepMine = merged(setPick(p, p.changes[0].id, 'mine'), b, theirs, mine)
  expect(yTrack(keepMine).keyframes.map((k: Json) => k.id)).toEqual(['k1'])
  const takeTheirs = merged(
    setPick(p, p.changes[0].id, 'theirs'),
    b,
    theirs,
    mine,
  )
  expect(yTrack(takeTheirs).keyframes.map((k: Json) => k.id)).toEqual([
    'k1',
    'k2',
  ])
})

test('a track replaced on one side is one whole-track change', () => {
  const b = baseState()
  const theirs = clone(b)
  const titleTracks =
    sheet(theirs).sequencesById.default.tracksByObject['Hero / Title']
  titleTracks.trackIdByPropPath['["y"]'] = 'track_y2'
  titleTracks.trackData = {
    track_y2: {type: 'BasicKeyframedTrack', keyframes: [kf('n1', 0, 5)]},
  }
  const mine = clone(b)
  const p = plan(b, theirs, mine)
  expect(p.changes).toHaveLength(1)
  expect(p.changes[0]).toMatchObject({
    kind: 'track',
    side: 'theirs',
    op: 'modify',
  })
  const m = merged(p, b, theirs, mine)
  const tracks = sheet(m).sequencesById.default.tracksByObject['Hero / Title']
  expect(tracks.trackIdByPropPath).toEqual({'["y"]': 'track_y2'})
  expect(Object.keys(tracks.trackData)).toEqual(['track_y2'])
})

test('a prop sequenced on one side only is a track add', () => {
  const b = baseState()
  const theirs = clone(b)
  const t = sheet(theirs).sequencesById.default.tracksByObject['Hero / Title']
  t.trackIdByPropPath['["opacity"]'] = 'track_o'
  t.trackData.track_o = {
    type: 'BasicKeyframedTrack',
    keyframes: [kf('o1', 0, 0), kf('o2', 1, 1)],
  }
  const mine = clone(b)
  const p = plan(b, theirs, mine)
  expect(p.changes.map((c) => [c.kind, c.op, c.path.prop])).toEqual([
    ['track', 'add', ['opacity']],
  ])
  const m = merged(p, b, theirs, mine)
  expect(
    sheet(m).sequencesById.default.tracksByObject['Hero / Title'].trackData
      .track_o.keyframes,
  ).toHaveLength(2)
})

test('GSAP clip timing and sequence length are single units', () => {
  const b = baseState()
  const theirs = clone(b)
  const clip =
    sheet(theirs).sequencesById.default.tracksByObject.GSAP.trackData.clip1
  clip.start = 0.75
  clip.duration = 1.5
  clip.ease = [0.42, 0, 1, 1]
  clip.cycleDuration = 0.5
  sheet(theirs).sequencesById.default.length = 4
  const mine = clone(b)
  sheet(mine).sequencesById.default.subUnitsPerUnit = 60

  const p = plan(b, theirs, mine)
  // Sequence-wide changes sort before object ones.
  expect(p.changes.map((c) => [c.kind, c.side])).toEqual([
    ['sequenceLength', 'conflict'],
    ['gsapClip', 'theirs'],
  ])
  const m = merged(setPick(p, p.changes[0].id, 'theirs'), b, theirs, mine)
  const seq = sheet(m).sequencesById.default
  expect(seq.length).toBe(4)
  expect(seq.subUnitsPerUnit).toBe(30)
  expect(seq.tracksByObject.GSAP.trackData.clip1).toMatchObject({
    start: 0.75,
    duration: 1.5,
    ease: [0.42, 0, 1, 1],
    cycleDuration: 0.5,
  })
})

test('a GSAP clip linked to a prop path is matched by the path', () => {
  const b = baseState()
  gsapTracks(b).trackIdByPropPath['["panelShow"]'] = 'clip1'
  const theirs = clone(b)
  gsapTracks(theirs).trackData.clip1.start = 2
  const mine = clone(b)
  const p = plan(b, theirs, mine)
  expect(p.changes).toHaveLength(1)
  expect(p.changes[0]).toMatchObject({
    kind: 'gsapClip',
    side: 'theirs',
    path: {prop: ['panelShow']},
  })
  const m = merged(p, b, theirs, mine)
  expect(gsapTracks(m).trackData.clip1.start).toBe(2)
  expect(gsapTracks(m).trackIdByPropPath).toEqual({'["panelShow"]': 'clip1'})
})

describe('animation clips', () => {
  const clip = (objectKey: string, start: number, extra: Json = {}) => ({
    type: 'SequenceClipTrack',
    source: {sheetId: 'Moves', objectKey},
    start,
    duration: 2,
    ...extra,
  })
  const titleTracks = (s: Json) =>
    sheet(s).sequencesById.default.tracksByObject['Hero / Title']
  const clips = (s: Json) =>
    Object.values(titleTracks(s).trackData as Json)
      .filter((t) => t.type === 'SequenceClipTrack')
      .map((t) => [t.source.objectKey, t.start])
      .sort()

  test('added, moved and removed clips merge, beside the keyframes', () => {
    const b = baseState()
    titleTracks(b).trackData.c1 = clip('Orbit', 0)
    titleTracks(b).trackData.c2 = clip('Shake', 0)
    const theirs = clone(b)
    titleTracks(theirs).trackData.c1.start = 4
    titleTracks(theirs).trackData.c3 = clip('Dolly', 1)
    const mine = clone(b)
    delete titleTracks(mine).trackData.c2
    const p = plan(b, theirs, mine)
    expect(p.conflicts).toBe(0)
    expect(p.changes.map((c) => [c.kind, c.op, c.side, c.path.clipId])).toEqual(
      [
        ['gsapClip', 'modify', 'theirs', 'c1'],
        ['gsapClip', 'remove', 'mine', 'c2'],
        ['gsapClip', 'add', 'theirs', 'c3'],
      ],
    )
    const m = merged(p, b, theirs, mine)
    expect(clips(m)).toEqual([
      ['Dolly', 1],
      ['Orbit', 4],
    ])
    expect(titleTracks(m).trackIdByPropPath).toEqual(
      titleTracks(b).trackIdByPropPath,
    )
  })

  test('changed differently on both sides conflicts', () => {
    const b = baseState()
    titleTracks(b).trackData.c1 = clip('Orbit', 0)
    const theirs = clone(b)
    titleTracks(theirs).trackData.c1.mode = 'add'
    const mine = clone(b)
    titleTracks(mine).trackData.c1.start = 1
    const p = plan(b, theirs, mine)
    expect(p.conflicts).toBe(1)
    expect(clips(merged(pickAll(p, 'mine'), b, theirs, mine))).toEqual([
      ['Orbit', 1],
    ])
  })

  test('both sides add the same source: one clip if identical, else both', () => {
    const b = baseState()
    const theirs = clone(b)
    titleTracks(theirs).trackData.t_new = clip('Orbit', 1)
    const mine = clone(b)
    titleTracks(mine).trackData.m_new = clip('Orbit', 1)
    let p = plan(b, theirs, mine)
    expect(p.changes.map((c) => c.side)).toEqual(['same'])
    expect(clips(merged(p, b, theirs, mine))).toEqual([['Orbit', 1]])

    titleTracks(mine).trackData.m_new.start = 5
    p = plan(b, theirs, mine)
    expect(p.conflicts).toBe(0)
    expect(clips(merged(p, b, theirs, mine))).toEqual([
      ['Orbit', 1],
      ['Orbit', 5],
    ])
  })
})

describe('GSAP clips that no prop path links to', () => {
  test('moved and resized on one side', () => {
    const b = baseState()
    const theirs = clone(b)
    gsapTracks(theirs).trackData.clip1.start = 2
    const mine = clone(b)
    let p = plan(b, theirs, mine)
    expect(p.changes).toHaveLength(1)
    expect(p.changes[0]).toMatchObject({
      kind: 'gsapClip',
      op: 'modify',
      side: 'theirs',
      pick: 'theirs',
      path: {objectKey: 'GSAP', variant: 'default', clipId: 'clip1'},
    })
    expect(gsapTracks(merged(p, b, theirs, mine)).trackData.clip1.start).toBe(2)

    // The other way round: mine's change survives.
    p = plan(b, mine, theirs)
    expect(p.changes[0]).toMatchObject({side: 'mine', pick: 'mine'})
    expect(gsapTracks(merged(p, b, mine, theirs)).trackData.clip1.start).toBe(2)

    gsapTracks(theirs).trackData.clip1.duration = 3
    p = plan(b, theirs, mine)
    expect(p.changes).toHaveLength(1)
    expect(gsapTracks(merged(p, b, theirs, mine)).trackData.clip1).toEqual(
      gsapTracks(theirs).trackData.clip1,
    )
  })

  test('changed differently on both sides conflicts; the same way does not', () => {
    const b = baseState()
    const theirs = clone(b)
    gsapTracks(theirs).trackData.clip1.start = 2
    const mine = clone(b)
    gsapTracks(mine).trackData.clip1.start = 1
    let p = plan(b, theirs, mine)
    expect(p.conflicts).toBe(1)
    expect(p.changes[0]).toMatchObject({kind: 'gsapClip', side: 'conflict'})
    expect(() => merged(p, b, theirs, mine)).toThrow('Resolve every conflict')
    const start = (pick: 'theirs' | 'mine' | 'base') =>
      gsapTracks(merged(setPick(p, p.changes[0].id, pick), b, theirs, mine))
        .trackData.clip1.start
    expect([start('theirs'), start('mine'), start('base')]).toEqual([2, 1, 0.5])

    // Both sides made the same edit to different fields: still one clip, so
    // it conflicts (the clip is the unit).
    gsapTracks(mine).trackData.clip1.start = 2
    gsapTracks(mine).trackData.clip1.duration = 4
    p = plan(b, theirs, mine)
    expect(p.changes[0].side).toBe('conflict')
    gsapTracks(mine).trackData.clip1 = clone(gsapTracks(theirs).trackData.clip1)
    p = plan(b, theirs, mine)
    expect(p.changes[0].side).toBe('same')
    expect(p.conflicts).toBe(0)
  })

  test('added on one side', () => {
    const b = baseState()
    const theirs = clone(b)
    gsapTracks(theirs).trackData.clip2 = gsapClip('hero', 1, 2)
    const mine = clone(b)
    let p = plan(b, theirs, mine)
    expect(p.changes).toHaveLength(1)
    expect(p.changes[0]).toMatchObject({
      kind: 'gsapClip',
      op: 'add',
      side: 'theirs',
      path: {clipId: 'clip2'},
    })
    expect(clipsOf(merged(p, b, theirs, mine), 'hero')).toHaveLength(1)

    // Added only locally: nothing to merge, and it stays.
    p = plan(b, mine, theirs)
    expect(p.changes[0]).toMatchObject({op: 'add', side: 'mine'})
    expect(clipsOf(merged(p, b, mine, theirs), 'hero')).toHaveLength(1)
  })

  test('removed on one side', () => {
    const b = baseState()
    const theirs = clone(b)
    delete gsapTracks(theirs).trackData.clip1
    const mine = clone(b)
    const p = plan(b, theirs, mine)
    expect(p.changes).toHaveLength(1)
    expect(p.changes[0]).toMatchObject({op: 'remove', side: 'theirs'})
    expect(gsapTracks(merged(p, b, theirs, mine)).trackData).toEqual({})
    // Removed locally: stays removed.
    const q = plan(b, mine, theirs)
    expect(gsapTracks(merged(q, b, mine, theirs)).trackData).toEqual({})
  })

  test('removed on one side and edited on the other conflicts', () => {
    const b = baseState()
    const theirs = clone(b)
    delete gsapTracks(theirs).trackData.clip1
    const mine = clone(b)
    gsapTracks(mine).trackData.clip1.start = 2
    const p = plan(b, theirs, mine)
    expect(p.changes).toHaveLength(1)
    expect(p.changes[0]).toMatchObject({side: 'conflict', op: 'remove'})
    const gone = merged(setPick(p, p.changes[0].id, 'theirs'), b, theirs, mine)
    expect(gsapTracks(gone).trackData).toEqual({})
    const kept = merged(setPick(p, p.changes[0].id, 'mine'), b, theirs, mine)
    expect(gsapTracks(kept).trackData.clip1.start).toBe(2)
  })

  test('clips on one object are separate units', () => {
    const b = baseState()
    gsapTracks(b).trackData.clip2 = gsapClip('hero', 1, 1)
    const theirs = clone(b)
    gsapTracks(theirs).trackData.clip1.start = 2
    const mine = clone(b)
    gsapTracks(mine).trackData.clip2.duration = 5
    const p = plan(b, theirs, mine)
    expect(p.changes.map((c) => [c.path.clipId, c.side])).toEqual([
      ['clip1', 'theirs'],
      ['clip2', 'mine'],
    ])
    const m = merged(p, b, theirs, mine)
    expect(gsapTracks(m).trackData.clip1.start).toBe(2)
    expect(gsapTracks(m).trackData.clip2.duration).toBe(5)
  })

  test('the same animation added on both sides is one clip', () => {
    const b = baseState()
    const theirs = clone(b)
    gsapTracks(theirs).trackData.t_new = gsapClip('hero', 1, 2)
    const mine = clone(b)
    gsapTracks(mine).trackData.m_new = gsapClip('hero', 3, 2)

    let p = plan(b, theirs, mine)
    expect(p.changes).toHaveLength(1)
    expect(p.changes[0]).toMatchObject({side: 'conflict', op: 'add'})
    for (const pick of ['theirs', 'mine', 'base'] as const) {
      const m = merged(setPick(p, p.changes[0].id, pick), b, theirs, mine)
      expect(clipsOf(m, 'hero').map((c) => c.start)).toEqual(
        pick === 'theirs' ? [1] : pick === 'mine' ? [3] : [],
      )
      expect(clipsOf(m)).toHaveLength(1)
    }

    // The same clip: nothing to choose, and still one clip.
    gsapTracks(mine).trackData.m_new = gsapClip('hero', 1, 2)
    p = plan(b, theirs, mine)
    expect(p.changes).toHaveLength(1)
    expect(p.changes[0].side).toBe('same')
    expect(clipsOf(merged(p, b, theirs, mine), 'hero')).toHaveLength(1)
    expect(
      clipsOf(merged(pickAll(p, 'mine'), b, theirs, mine), 'hero'),
    ).toHaveLength(1)
  })

  test('two different animations added on both sides stay two clips', () => {
    const b = baseState()
    const theirs = clone(b)
    gsapTracks(theirs).trackData.t_new = gsapClip('hero', 1, 2)
    const mine = clone(b)
    gsapTracks(mine).trackData.m_new = gsapClip('nav', 1, 2)
    const p = plan(b, theirs, mine)
    expect(p.changes.map((c) => c.side).sort()).toEqual(['mine', 'theirs'])
    const m = merged(p, b, theirs, mine)
    expect(clipsOf(m, 'hero')).toHaveLength(1)
    expect(clipsOf(m, 'nav')).toHaveLength(1)
  })

  test('a clip on an object or sequence only one side has', () => {
    const b = baseState()
    const theirs = clone(b)
    sheet(theirs).sequencesById.default.tracksByObject.Other = {
      trackIdByPropPath: {},
      trackData: {c9: gsapClip('other', 0, 1)},
    }
    sheet(theirs).sequencesById.mobile = {
      type: 'PositionalSequence',
      length: 3,
      subUnitsPerUnit: 30,
      tracksByObject: {
        GSAP: {trackIdByPropPath: {}, trackData: {c8: gsapClip('panel', 0, 1)}},
      },
    }
    const mine = clone(b)
    const p = plan(b, theirs, mine)
    expect(p.changes.filter((c) => c.kind === 'gsapClip')).toHaveLength(2)
    const m = merged(pickAll(p, 'theirs'), b, theirs, mine)
    expect(jsonEqual(m.sheetsById, theirs.sheetsById)).toBe(true)
  })
})

test('variant static overrides and variant membership', () => {
  const b = baseState()
  sheet(b).staticOverridesByVariant = {
    mobile: {byObject: {Nav: {color: 'red'}}},
  }
  sheet(b).variantObjectOverrides = {mobile: ['Nav']}
  const theirs = clone(b)
  sheet(theirs).staticOverridesByVariant.mobile.byObject.Nav.color = 'blue'
  sheet(theirs).variantObjectOverrides.mobile.push('Hero / Title')
  const mine = clone(b)
  sheet(mine).staticOverridesByVariant.mobile.byObject.Nav.color = 'green'

  let p = plan(b, theirs, mine)
  expect(p.changes.map((c) => [c.kind, c.path.variant, c.side])).toEqual([
    ['object', 'mobile', 'theirs'],
    ['static', 'mobile', 'conflict'],
  ])
  p = pickAll(p, 'theirs')
  const m = merged(p, b, theirs, mine)
  expect(sheet(m).staticOverridesByVariant.mobile.byObject.Nav.color).toBe(
    'blue',
  )
  expect(sheet(m).variantObjectOverrides.mobile).toEqual([
    'Nav',
    'Hero / Title',
  ])
})

test('the deprecated sheet.sequence is read as sequencesById.default', () => {
  const b = baseState()
  const legacy = clone(b)
  sheet(legacy).sequence = sheet(legacy).sequencesById.default
  delete sheet(legacy).sequencesById
  expect(normalizeState(s(legacy))).toEqual(normalizeState(s(b)))

  const theirs = clone(b)
  yTrack(theirs).keyframes[0].value = 7
  // Base and mine in the old shape, theirs in the new one.
  const p = plan(legacy, theirs, legacy)
  expect(p.changes).toHaveLength(1)
  const m = merged(p, legacy, theirs, legacy)
  expect(sheet(m).sequence).toBeUndefined()
  expect(yTrack(m).keyframes[0].value).toBe(7)
})

test('sheets added on one side', () => {
  const b = baseState()
  const theirs = clone(b)
  theirs.sheetsById.About = {
    staticOverrides: {byObject: {Copy: {opacity: 0.3}}},
  }
  const mine = clone(b)
  const p = plan(b, theirs, mine)
  expect(p.changes.map((c) => [c.path.sheetId, c.op])).toEqual([
    ['About', 'add'],
  ])
  const m = merged(p, b, theirs, mine)
  expect(m.sheetsById.About.staticOverrides.byObject.Copy.opacity).toBe(0.3)
})

test('unknown sheet fields are compared whole', () => {
  const b = baseState()
  const theirs = clone(b)
  sheet(theirs).futureThing = {a: 1}
  const p = plan(b, theirs, clone(b))
  expect(p.changes[0]).toMatchObject({
    kind: 'other',
    path: {field: 'futureThing'},
  })
  expect(sheet(merged(p, b, theirs, clone(b))).futureThing).toEqual({a: 1})
})

test('revision history: new head, mine, theirs, rest of mine', () => {
  const b = baseState()
  const theirs = clone(b)
  theirs.revisionHistory = ['r_theirs', 'r_base', 'r_older']
  title(theirs).opacity = 0.5
  const mine = clone(b)
  mine.revisionHistory = ['r_mine', 'r_base', 'r_older']
  const m = merged(plan(b, theirs, mine), b, theirs, mine)
  expect(m.revisionHistory).toEqual([
    'r_merged',
    'r_mine',
    'r_theirs',
    'r_base',
    'r_older',
  ])
  expect(m.definitionVersion).toBe('0.4.0')
})

test('pickAll, resetPicks', () => {
  const b = baseState()
  const theirs = clone(b)
  title(theirs).opacity = 0.5
  title(theirs).color.r = 0
  const mine = clone(b)
  title(mine).color.r = 0.5
  sheet(mine).staticOverrides.byObject.Nav.blur = 3
  const p = plan(b, theirs, mine)
  expect(unresolvedCount(p)).toBe(1)
  const allMine = pickAll(p, 'mine')
  expect(unresolvedCount(allMine)).toBe(0)
  const m = merged(allMine, b, theirs, mine)
  expect(jsonEqual(m.sheetsById, normalizeState(s(mine)).sheetsById)).toBe(true)
  expect(resetPicks(allMine)).toEqual(p)
})

test('applying with every pick on theirs reproduces theirs', () => {
  const b = baseState()
  const theirs = clone(b)
  title(theirs).opacity = 0.2
  yTrack(theirs).keyframes.push(kf('k9', 2, 3))
  gsapTracks(theirs).trackData.clip1.start = 2
  gsapTracks(theirs).trackData.clip2 = gsapClip('hero', 1, 1)
  delete sheet(theirs).staticOverrides.byObject.Nav
  const mine = clone(b)
  title(mine).opacity = 0.9
  sheet(mine).staticOverrides.byObject['Hero / Image'].scale = 2
  yTrack(mine).keyframes[0].value = 50
  gsapTracks(mine).trackData.clip1.start = 1
  const m = merged(pickAll(plan(b, theirs, mine), 'theirs'), b, theirs, mine)
  expect(jsonEqual(m.sheetsById, theirs.sheetsById)).toBe(true)
})

describe('objects made in Studio', () => {
  const STAR = 'Sticker / Star'
  const add = (j: Json, key: string, values?: Json, factory = 'Sticker') => {
    ;(sheet(j).createdObjects ??= {})[key] = {factory}
    if (values) sheet(j).staticOverrides.byObject[key] = values
    return j
  }
  const animate = (j: Json, key: string, prop: string, value: number) => {
    sheet(j).sequencesById.default.tracksByObject[key] = {
      trackIdByPropPath: {[JSON.stringify([prop])]: `t_${prop}`},
      trackData: {
        [`t_${prop}`]: {
          type: 'BasicKeyframedTrack',
          keyframes: [kf('k', 0, value)],
        },
      },
    }
    return j
  }
  const remove = (j: Json, key: string) => {
    delete sheet(j).createdObjects[key]
    delete sheet(j).staticOverrides.byObject[key]
    delete sheet(j).sequencesById.default.tracksByObject[key]
    return j
  }
  const valuesOf = (j: Json, key: string) =>
    sheet(j).staticOverrides.byObject[key]

  test('two people adding different objects merge without a conflict', () => {
    const b = baseState()
    const theirs = animate(add(clone(b), STAR, {x: 40}), STAR, 'y', 3)
    const mine = add(clone(b), 'Sticker / Moon', {x: 90})
    const p = plan(b, theirs, mine)
    expect(p.conflicts).toBe(0)
    expect(p.changes.map((c) => [c.kind, c.op, c.path, c.side])).toEqual([
      [
        'created',
        'add',
        {sheetId: 'Home', objectKey: 'Sticker / Moon'},
        'mine',
      ],
      ['created', 'add', {sheetId: 'Home', objectKey: STAR}, 'theirs'],
    ])
    const m = merged(p, b, theirs, mine)
    expect(sheet(m).createdObjects).toEqual({
      'Sticker / Moon': {factory: 'Sticker'},
      [STAR]: {factory: 'Sticker'},
    })
    expect(valuesOf(m, STAR)).toEqual({x: 40})
    expect(valuesOf(m, 'Sticker / Moon')).toEqual({x: 90})
    expect(sheet(m).sequencesById.default.tracksByObject[STAR]).toEqual(
      sheet(theirs).sequencesById.default.tracksByObject[STAR],
    )
  })

  test('the first objects on a sheet only one side has', () => {
    const b = baseState()
    const theirs = clone(b)
    theirs.sheetsById.About = {
      createdObjects: {[STAR]: {factory: 'Sticker'}},
      staticOverrides: {byObject: {}},
    }
    const m = merged(plan(b, theirs, clone(b)), b, theirs, clone(b))
    expect(m.sheetsById.About.createdObjects).toEqual({
      [STAR]: {factory: 'Sticker'},
    })
  })

  test('the same key added on both sides is one choice between two objects', () => {
    const b = baseState()
    const theirs = add(clone(b), STAR, {x: 40, y: 1})
    const mine = add(clone(b), STAR, {x: 90})
    const p = plan(b, theirs, mine)
    expect(p.changes.map((c) => [c.kind, c.side])).toEqual([
      ['created', 'conflict'],
    ])
    const m = merged(pickAll(p, 'theirs'), b, theirs, mine)
    expect(valuesOf(m, STAR)).toEqual({x: 40, y: 1})
    expect(valuesOf(merged(pickAll(p, 'mine'), b, theirs, mine), STAR)).toEqual(
      {x: 90},
    )
  })

  test('an object on every side merges by value', () => {
    const b = add(baseState(), STAR, {x: 0, y: 0})
    const theirs = clone(b)
    valuesOf(theirs, STAR).x = 1
    const mine = clone(b)
    valuesOf(mine, STAR).y = 2
    const p = plan(b, theirs, mine)
    expect(p.conflicts).toBe(0)
    expect(valuesOf(merged(p, b, theirs, mine), STAR)).toEqual({x: 1, y: 2})
  })

  test('deleted on one side, untouched on the other', () => {
    const b = animate(add(baseState(), STAR, {x: 1}), STAR, 'y', 3)
    const theirs = remove(clone(b), STAR)
    const p = plan(b, theirs, clone(b))
    expect(p.changes.map((c) => [c.kind, c.op, c.side])).toEqual([
      ['created', 'remove', 'theirs'],
    ])
    const m = merged(p, b, theirs, clone(b))
    expect(sheet(m).createdObjects).toBeUndefined()
    expect(JSON.stringify(m.sheetsById)).not.toContain('Star')
  })

  test('deleted on one side and edited on the other conflicts', () => {
    const b = animate(add(baseState(), STAR, {x: 1}), STAR, 'y', 3)
    const deleted = remove(clone(b), STAR)
    const edited = clone(b)
    valuesOf(edited, STAR).x = 2
    animate(edited, STAR, 'z', 5)

    for (const [theirs, mine] of [
      [deleted, edited],
      [edited, deleted],
    ]) {
      const p = plan(b, theirs, mine)
      expect(p.changes.map((c) => [c.kind, c.side])).toEqual([
        ['created', 'conflict'],
      ])
      for (const pick of ['theirs', 'mine', 'base'] as const) {
        const picked = {theirs, mine, base: b}[pick]
        const m = merged(pickAll(p, pick), b, theirs, mine)
        expect(valuesOf(m, STAR)).toEqual(valuesOf(picked, STAR))
        expect(sheet(m).createdObjects ?? {}).toEqual(
          sheet(picked).createdObjects,
        )
        expect(sheet(m).sequencesById.default.tracksByObject[STAR]).toEqual(
          sheet(picked).sequencesById.default.tracksByObject[STAR],
        )
      }
    }
  })
})

describe('paths', () => {
  const pathState = (change: (path: Json) => void = () => {}): OnDiskState => {
    const state = baseState()
    const path: Json = {
      type: 'path',
      closed: false,
      timing: 'points',
      easeIn: 0.25,
      easeOut: 0.25,
      lean: 0,
      points: [
        {id: 'a', pos: [0, 0, 0]},
        {id: 'b', pos: [1, 0, 0]},
        {id: 'c', pos: [2, 0, 0]},
      ],
      look: [{id: 'k', after: 'a', k: 0, to: {type: 'ahead'}}],
    }
    change(path)
    state.sheetsById.Home.staticOverrides.byObject.Fly = {path}
    return state as unknown as OnDiskState
  }
  const pathIn = (state: OnDiskState): Json =>
    (state as unknown as Json).sheetsById.Home.staticOverrides.byObject.Fly.path

  it('merges different points, look keys and settings', () => {
    const base = pathState()
    const theirs = pathState((p) => {
      p.points[1].pos = [1, 5, 0]
      p.points.splice(
        2,
        0,
        {id: 'n', pos: [1.5, 0, 0]},
        {id: 'm', pos: [1.7, 0, 0]},
      )
      p.lean = 0.5
    })
    const mine = pathState((p) => {
      p.points[2].at = 0.9
      p.points.shift()
      p.look.push({id: 'l', after: 'b', k: 0, to: {type: 'ahead'}})
    })
    const plan = diff3(base, theirs, mine)
    expect(plan.conflicts).toBe(0)
    expect(plan.changes.map((c) => c.path.prop!.join('.'))).toContain(
      'path.point 2',
    )
    const merged = pathIn(applyMerge(plan, base, theirs, mine, 'r_new'))
    expect(merged.points).toEqual([
      {id: 'b', pos: [1, 5, 0]},
      {id: 'n', pos: [1.5, 0, 0]},
      {id: 'm', pos: [1.7, 0, 0]},
      {id: 'c', pos: [2, 0, 0], at: 0.9},
    ])
    expect(merged.look).toHaveLength(2)
    expect(merged.lean).toBe(0.5)
  })

  it('asks about a point that both sides changed', () => {
    const base = pathState()
    const theirs = pathState((p) => (p.points[1].pos = [1, 5, 0]))
    const mine = pathState((p) => (p.points[1].pos = [1, 7, 0]))
    const plan = diff3(base, theirs, mine)
    expect(plan.conflicts).toBe(1)
    const picked = setPick(plan, plan.changes[0].id, 'theirs')
    const merged = pathIn(applyMerge(picked, base, theirs, mine, 'r_new'))
    expect(merged.points[1].pos).toEqual([1, 5, 0])
  })

  it('keeps a path that only one side has whole', () => {
    const base = baseState() as unknown as OnDiskState
    const theirs = pathState()
    const plan = diff3(base, theirs, base)
    expect(plan.changes).toHaveLength(1)
    expect(pathIn(applyMerge(plan, base, theirs, base, 'r_new'))).toEqual(
      pathIn(theirs),
    )
  })
})
