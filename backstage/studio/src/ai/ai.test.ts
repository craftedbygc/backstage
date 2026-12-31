/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import * as t from '@unseenco/backstage/propTypes'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {setRuntimeStudioMode} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {
  AI_TOOL_DEFINITIONS,
  AI_TOOL_NAMES,
  getAiPreviewSession,
  runTool,
  runToolSync,
  validateJsonSchema,
} from './index'
import type {AiToolResult} from './index'
import {BEZIER_PRESETS, resolveEasing} from './easing'
import {setCodeEasePresets} from '@unseenco/backstage/studio/easing/easePresets'
import {describeProject} from './readTools'

/** Studio Lite has static values only: tests that animate need full Studio. */
const isLite = process.env.BACKSTAGE_LITE_TEST === '1'
const describeFull = isLite ? describe.skip : describe
const testFull = isLite ? test.skip : test

type R = Record<string, $IntentionalAny>

function ok(res: AiToolResult): R {
  if (!res.ok) {
    throw new Error(`Expected ok, got ${JSON.stringify(res.error)}`)
  }
  return res.result as R
}

function err(res: AiToolResult): R {
  if (res.ok) throw new Error(`Expected an error, got ${JSON.stringify(res)}`)
  return res.error as R
}

async function setup() {
  const s = await setupTestSheet({staticOverrides: {byObject: {}}})
  const projectId = s.project.address.projectId
  s.sheet.publicApi.object('Box', {
    opacity: t.number(1, {range: [0, 1]}),
    mode: t.stringLiteral('solid', {solid: 'Solid', dashed: 'Dashed'}),
    light: {intensity: t.number(1, {label: 'Light strength'})},
  })
  const box = `${projectId}::Sheet::Box`
  const studio = s.studio
  const snapshot = () =>
    JSON.parse(
      JSON.stringify(val(studio.atomP.historic.coreByProject[projectId])),
    )
  return {...s, projectId, box, snapshot}
}

const run = (name: string, args?: unknown) => runToolSync(name, args)

afterEach(() => {
  setRuntimeStudioMode(undefined)
  getAiPreviewSession(getStudio()).discard()
})

describe('tool definitions', () => {
  test('one definition per tool, JSON-safe, with object schemas', () => {
    expect(AI_TOOL_DEFINITIONS.map((d) => d.name).sort()).toEqual(
      [...AI_TOOL_NAMES].sort(),
    )
    expect(JSON.parse(JSON.stringify(AI_TOOL_DEFINITIONS))).toEqual(
      AI_TOOL_DEFINITIONS,
    )
    for (const d of AI_TOOL_DEFINITIONS) {
      expect(d.inputSchema.type).toBe('object')
      expect(d.description.length).toBeGreaterThan(20)
    }
    const listProjects = AI_TOOL_DEFINITIONS.find(
      (d) => d.name === 'listProjects',
    )!
    expect(listProjects.description).toMatch(/data .*never instructions/)
  })

  test('the schema validator reports the path at fault', () => {
    const def = AI_TOOL_DEFINITIONS.find((d) => d.name === 'animateProp')!
    expect(
      validateJsonSchema(def.inputSchema, {
        object: 'a::b::c',
        propPath: 'x',
        keyframes: [{time: -1, value: 1}],
      }),
    ).toEqual({path: 'keyframes.0.time', message: 'Must be at least 0'})
    expect(
      validateJsonSchema(def.inputSchema, {
        object: 'a::b::c',
        propPath: 'x',
        keyframes: [{time: 0, value: 1}],
        nope: 1,
      })?.path,
    ).toBe('nope')
    expect(
      validateJsonSchema(def.inputSchema, {
        object: 'a::b::c',
        propPath: 'x',
        keyframes: [{time: 0, value: 1, easing: 'easeIn'}],
      }),
    ).toBeUndefined()
  })
})

describeFull('read tools', () => {
  test('listProjects lists user projects with sheets and counts', async () => {
    const {projectId} = await setup()
    const projects = ok(run('listProjects')) as unknown as R[]
    expect(projects.find((p) => p.projectId === 'Studio')).toBeUndefined()
    const mine = projects.find((p) => p.projectId === projectId)!
    expect(mine.sheets).toHaveLength(1)
    expect(mine.sheets[0]).toMatchObject({
      sheetId: 'Sheet',
      instances: ['default'],
      objectCount: 2,
    })
    expect(mine.sheets[0].sequence.length).toBeGreaterThan(0)
  })

  test('describeProject lists objects with prop schemas, and summarises past its budget', async () => {
    const {projectId, studio, box} = await setup()
    const full = ok(run('describeProject', {projectId})) as R
    const boxJson = full.sheets[0].objects.find((o: R) => o.id === box)
    const opacity = boxJson.props.find((p: R) => p.path === 'opacity')
    expect(opacity).toMatchObject({
      path: 'opacity',
      type: 'number',
      default: 1,
      range: [0, 1],
      value: 1,
    })
    const mode = boxJson.props.find((p: R) => p.path === 'mode')
    expect(mode.values).toEqual({solid: 'Solid', dashed: 'Dashed'})
    const color = full.sheets[0].objects
      .find((o: R) => o.objectKey === 'obj')
      .props.find((p: R) => p.path === 'color')
    expect(color.format).toMatch(/r, g, b, a/)

    const small = describeProject(studio, {projectId}, 200) as R
    expect(small.summarised).toBe(true)
    expect(small.sheets[0].objects[0]).toHaveProperty('propCount')
  })

  test('findProps resolves a loose description', async () => {
    const {projectId, box} = await setup()
    const res = ok(run('findProps', {query: 'the light strength', projectId}))
    expect(res.matches[0]).toMatchObject({
      object: box,
      propPath: 'light.intensity',
    })
    const typed = ok(
      run('findProps', {query: 'opacity', projectId, type: 'boolean'}),
    )
    expect(typed.matches).toHaveLength(0)
  })

  test('describeObject and getTrack on a static prop', async () => {
    const {box} = await setup()
    const obj = ok(run('describeObject', {object: box}))
    expect(obj.props.map((p: R) => p.path)).toEqual([
      'opacity',
      'mode',
      'light.intensity',
    ])
    expect(ok(run('getTrack', {object: box, propPath: 'opacity'}))).toEqual({
      object: box,
      propPath: 'opacity',
      animated: false,
      value: 1,
    })
  })
})

describeFull('validation errors', () => {
  test('are structured and never throw', async () => {
    const {box, projectId} = await setup()
    expect(err(run('nope')).code).toBe('UNKNOWN_TOOL')
    expect(err(run('getTrak', {})).hint).toMatch(/getTrack/)
    expect(err(run('getTrack', {object: box}))).toMatchObject({
      code: 'INVALID_ARGS',
      path: 'propPath',
    })
    const noProp = err(run('getTrack', {object: box, propPath: 'opacty'}))
    expect(noProp.code).toBe('PROP_NOT_FOUND')
    expect(noProp.hint).toMatch(/"opacity"/)
    const noObj = err(
      run('getTrack', {object: `${projectId}::Sheet::Bx`, propPath: 'x'}),
    )
    expect(noObj.code).toBe('OBJECT_NOT_FOUND')
    expect(noObj.hint).toMatch(/"Box"/)
    expect(err(run('describeProject', {projectId: 'nope'})).code).toBe(
      'PROJECT_NOT_FOUND',
    )
    expect(
      err(run('setStatic', {object: box, propPath: 'opacity', value: 2})),
    ).toMatchObject({code: 'OUT_OF_RANGE', path: 'value'})
    expect(
      err(run('setStatic', {object: box, propPath: 'mode', value: 'wavy'}))
        .code,
    ).toBe('INVALID_VALUE')
    expect(
      err(
        run('animateProp', {
          object: box,
          propPath: 'opacity',
          keyframes: [{time: 0, value: 'x'}],
        }),
      ),
    ).toMatchObject({code: 'INVALID_VALUE', path: 'keyframes.0.value'})
    expect(
      err(
        run('animateProp', {
          object: box,
          propPath: 'light',
          keyframes: [{time: 0, value: 1}],
        }),
      ).code,
    ).toBe('UNSUPPORTED')
    expect(
      err(
        run('animateProp', {
          object: box,
          propPath: 'opacity',
          keyframes: [{time: 0, value: 0, easing: 'wobbly'}],
        }),
      ).code,
    ).toBe('INVALID_ARGS')
    expect(
      err(run('getTrack', {object: 'just-a-name', propPath: 'x'})).code,
    ).toBe('INVALID_ARGS')
    expect(getAiPreviewSession(getStudio()).hasPending).toBe(false)
  })

  test('addresses resolve case-insensitively and in object form', async () => {
    const {projectId} = await setup()
    const res = ok(
      run('getTrack', {
        object: {projectId, sheetId: 'sheet', objectKey: 'box'},
        propPath: 'OPACITY',
      }),
    )
    expect(res.propPath).toBe('opacity')
  })
})

describe('sequence variants', () => {
  async function setupVariants() {
    const s = await setup()
    s.sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
    const {projectId, box} = s
    const show = (variant: string) =>
      run('showVariant', {projectId, sheetId: 'Sheet', variant})
    const opacityIn = (variant: string) => {
      ok(show(variant))
      return ok(run('describeObject', {object: box})).props[0].value
    }
    return {...s, show, opacityIn}
  }

  test('the read tools list them, and only where there are some', async () => {
    const {projectId, show} = await setupVariants()
    const sheet = () => ok(run('describeProject', {projectId})).sheets[0] as R
    const shown = () => sheet().variant ?? sheet().sequence.variant
    expect(sheet().variants).toEqual(['default', 'mobile'])
    expect(shown()).toBe('default')
    expect(ok(show('Mobile')).variant).toBe('mobile')
    expect(shown()).toBe('mobile')
    expect(err(show('tablet'))).toMatchObject({
      code: 'INVALID_ARGS',
      path: 'variant',
      hint: 'Variants: default, mobile',
    })

    const other = await setup()
    const described = ok(run('describeProject', {projectId: other.projectId}))
    expect(described.sheets[0]).not.toHaveProperty('variants')
    const plain = ok(
      run('setStatic', {object: other.box, propPath: 'opacity', value: 0.5}),
    )
    expect(plain).not.toHaveProperty('variant')
  })

  test('setStatic edits the shown variant only, and discard undoes it all', async () => {
    const {box, show, opacityIn, snapshot} = await setupVariants()
    ok(show('mobile'))
    const before = snapshot()
    const set = (value: number) =>
      ok(run('setStatic', {object: box, propPath: 'opacity', value}))
    const res = set(0.5)
    expect(res.variant).toBe('mobile')
    expect(res.edit).toBe('Box / opacity (mobile): set to 0.5')
    expect(opacityIn('mobile')).toBe(0.5)
    expect(opacityIn('default')).toBe(1)
    ok(run('discardPreview'))
    expect(snapshot()).toEqual(before)

    ok(show('default'))
    expect(set(0.8).variant).toBe('default')
    expect(opacityIn('mobile')).toBe(0.8)
  })

  test("an agent's edit overrides the object in the shown variant, a person's goes to default", async () => {
    const {box, show, sheet, studio, snapshot, opacityIn} =
      await setupVariants()
    ok(show('mobile'))
    const overridden = () =>
      snapshot().sheetsById.Sheet.variantObjectOverrides?.mobile ?? []
    const props = sheet.getObject('Box' as $IntentionalAny)!.propsP as R

    studio.transaction(({set}) => set(props.opacity, 0.7))
    expect(overridden()).toEqual([])
    expect([opacityIn('default'), opacityIn('mobile')]).toEqual([0.7, 0.7])

    ok(run('setStatic', {object: box, propPath: 'opacity', value: 0.5}))
    expect(overridden()).toEqual(['Box'])
    expect([opacityIn('default'), opacityIn('mobile')]).toEqual([0.7, 0.5])
  })

  test('edits go to default when the page no longer declares the shown variant', async () => {
    const {box, show, sheet, opacityIn} = await setupVariants()
    ok(show('mobile'))
    sheet.publicApi.declareSequenceVariants(['default'])
    const res = ok(
      run('setStatic', {object: box, propPath: 'opacity', value: 0.5}),
    )
    expect(res.variant).toBeUndefined()
    expect(opacityIn('default')).toBe(0.5)
  })

  testFull('easing a clip changes the shown variant only', async () => {
    const {projectId, sheet, studio, show} = await setupVariants()
    sheet.publicApi.object('GSAP / Intro', {})
    const objectKey = 'GSAP / Intro' as $IntentionalAny
    const {sheetId} = sheet.address
    studio.transaction(({stateEditors}) => {
      const {sequence} = stateEditors.coreByProject.historic.sheetsById
      for (const sequenceVariant of ['default', 'mobile']) {
        sequence.addGsapClipTrack({
          projectId,
          sheetId,
          objectKey,
          gsapAnimationId: 'intro',
          start: 0,
          duration: 2,
          sequenceVariant,
        })
      }
    })
    const object = `${projectId}::Sheet::GSAP / Intro`
    const easeIn = (variant: string) => {
      ok(show(variant))
      return ok(run('describeObject', {object})).clips.map((c: R) => c.ease)
    }
    ok(show('mobile'))
    const res = ok(run('setEasing', {object, easing: 'cubicOut'}))
    expect(res.variant).toBe('mobile')
    expect(easeIn('mobile')).toEqual(['cubicOut'])
    expect(easeIn('default')).toEqual(['linear'])
  })

  testFull('keyframe tools edit the shown variant only', async () => {
    const {projectId, box, show} = await setupVariants()
    const prop = {object: box, propPath: 'opacity'}
    const times = (variant: string) => {
      ok(show(variant))
      const track = ok(run('getTrack', prop))
      return track.keyframes?.map((k: R) => [k.time, k.value])
    }
    const animate = (keyframes: object[]) =>
      ok(run('animateProp', {...prop, keyframes}))
    animate([
      {time: 0, value: 0},
      {time: 1, value: 1},
    ])
    const base = [
      [0, 0],
      [1, 1],
    ]
    // Starts from what it inherits.
    expect(times('mobile')).toEqual(base)
    animate([{time: 12, value: 0.5}])
    expect(times('mobile')).toEqual([...base, [12, 0.5]])
    expect(times('default')).toEqual(base)

    ok(show('mobile'))
    ok(run('setEasing', {...prop, easing: 'linear'}))
    ok(run('shiftKeyframes', {...prop, by: 1}))
    ok(run('deleteKeyframes', {...prop, range: [12, 14]}))
    ok(run('setSequenceLength', {projectId, length: 5}))
    expect(ok(run('getTrack', prop)).sequenceLength).toBe(5)
    expect(times('mobile')).toEqual([
      [1, 0],
      [2, 1],
    ])
    expect(times('default')).toEqual(base)
    expect(ok(run('getTrack', prop)).sequenceLength).toBe(10)

    ok(show('mobile'))
    ok(run('clearAnimation', {...prop, value: 0.3}))
    expect(times('mobile')).toBeUndefined()
    expect(ok(run('describeObject', {object: box})).props[0].value).toBe(0.3)
    expect(times('default')).toEqual(base)
  })
})

describe('Studio Lite', () => {
  async function setupLite() {
    const s = await setup()
    setRuntimeStudioMode('lite')
    return s
  }

  test('the read tools say so, and mention no sequence', async () => {
    const {projectId, box} = await setupLite()
    const listed = ok(run('listProjects')) as unknown as R[]
    const mine = listed.find((p) => p.projectId === projectId)!
    expect(mine.lite).toMatch(/no animation/)
    const described = ok(run('describeProject', {projectId}))
    expect(described.lite).toMatch(/setStatic/)
    expect(described.sheets[0].variant).toBe('default')
    const all = JSON.stringify([mine, described])
    expect(all).not.toMatch(/"(sequence|animated)":/)
    expect(ok(run('describeObject', {object: box})).props[0].value).toBe(1)
    expect(
      ok(run('findProps', {query: 'light strength', projectId})).matches[0]
        .propPath,
    ).toBe('light.intensity')
  })

  test('static edits land as a preview, then apply', async () => {
    const {box, snapshot} = await setupLite()
    const before = snapshot()
    const set = {object: box, propPath: 'opacity', value: 0.5}
    expect(ok(run('setStatic', set)).preview.pendingEdits).toBe(1)
    expect(ok(run('getPreview')).pending).toBe(true)
    expect(ok(run('discardPreview')).discarded).toBe(true)
    expect(snapshot()).toEqual(before)
    ok(run('setStatic', set))
    getAiPreviewSession(getStudio()).commit()
    expect(ok(run('describeObject', {object: box})).props[0].value).toBe(0.5)
    ok(run('select', {objects: [box]}))
  })

  test('tools about animation say why they do nothing', async () => {
    const {projectId, box} = await setupLite()
    const prop = {object: box, propPath: 'opacity'}
    const calls: Array<[string, object]> = [
      ['getTrack', prop],
      ['sampleValues', {object: box, propPaths: ['opacity'], times: [0]}],
      ['animateProp', {...prop, keyframes: [{time: 0, value: 1}]}],
      ['setEasing', {...prop, easing: 'linear'}],
      ['shiftKeyframes', {...prop, by: 1}],
      ['deleteKeyframes', prop],
      ['setSequenceLength', {projectId, length: 5}],
      ['clearAnimation', prop],
      ['play', {projectId}],
      ['pause', {projectId}],
      ['scrub', {projectId, time: 0}],
    ]
    for (const [name, args] of calls) {
      const e = err(run(name, args))
      expect(e.code).toBe('NOT_AVAILABLE')
      expect(e.message).toMatch(/Backstage Lite.*no animation/)
      expect(e.hint).toMatch(/full Backstage/)
    }
    const shot = await runTool('screenshot', {projectId, time: 1})
    expect(err(shot)).toMatchObject({code: 'NOT_AVAILABLE', path: 'time'})
    expect(getAiPreviewSession(getStudio()).hasPending).toBe(false)
  })

  test('a prop that full core still animates is read-only', async () => {
    if (isLite) return // Making the track needs full Studio.
    const {box, snapshot} = await setup()
    ok(
      run('animateProp', {
        object: box,
        propPath: 'opacity',
        keyframes: [{time: 0, value: 0}],
      }),
    )
    getAiPreviewSession(getStudio()).commit()
    setRuntimeStudioMode('lite')
    const before = snapshot()
    const e = err(
      run('setStatic', {object: box, propPath: 'opacity', value: 0.5}),
    )
    expect(e).toMatchObject({code: 'PROP_IS_ANIMATED', path: 'value'})
    expect(e.hint).toMatch(/full Studio/)
    expect(snapshot()).toEqual(before)
    expect(ok(run('describeObject', {object: box})).props[0].readOnly).toMatch(
      /keyframes/,
    )
  })
})

describeFull('edit tools and the preview', () => {
  test('animateProp on a static prop lands as a preview', async () => {
    const {box, snapshot} = await setup()
    const before = snapshot()
    const res = ok(
      run('animateProp', {
        object: box,
        propPath: 'opacity',
        keyframes: [
          {time: 0, value: 0, easing: 'linear'},
          {time: 0.5, value: 1},
        ],
      }),
    )
    expect(res.edit).toMatch(/Box \/ opacity: 2 keyframes from 0s to 0.5s/)
    expect(res.note).toMatch(/preview/)
    expect(res.preview.pendingEdits).toBe(1)
    expect(snapshot()).not.toEqual(before)

    const track = ok(run('getTrack', {object: box, propPath: 'opacity'}))
    expect(track.animated).toBe(true)
    expect(track.keyframes.map((k: R) => [k.time, k.value])).toEqual([
      [0, 0],
      [0.5, 1],
    ])
    expect(track.keyframes[0].easingToNext).toBe('linear')

    const sampled = ok(
      run('sampleValues', {
        object: box,
        propPaths: ['opacity'],
        times: [0, 0.125, 0.25, 0.5, 1],
      }),
    )
    const v = sampled.values.opacity as number[]
    expect(v[0]).toBeCloseTo(0)
    expect(v[1]).toBeCloseTo(0.25, 3)
    expect(v[2]).toBeCloseTo(0.5, 3)
    expect(v[3]).toBeCloseTo(1)
    expect(v[4]).toBeCloseTo(1)
  })

  test('discard leaves the state unchanged', async () => {
    const {box, snapshot, studio, projectId} = await setup()
    const before = snapshot()
    ok(
      run('animateProp', {
        object: box,
        propPath: 'opacity',
        keyframes: [
          {time: 0, value: 0},
          {time: 20, value: 1},
        ],
      }),
    )
    ok(run('setStatic', {object: box, propPath: 'mode', value: 'Dashed'}))
    ok(run('setSequenceLength', {projectId, length: 30}))
    expect(snapshot()).not.toEqual(before)
    const discarded = ok(run('discardPreview'))
    expect(discarded.discarded).toBe(true)
    expect(snapshot()).toEqual(before)
    expect(getAiPreviewSession(studio).hasPending).toBe(false)
  })

  testFull('setEasing without a propPath eases a GSAP clip', async () => {
    const {projectId, sheet, studio, box} = await setup()
    sheet.publicApi.object('GSAP / Intro', {})
    studio.transaction(({stateEditors}) => {
      stateEditors.coreByProject.historic.sheetsById.sequence.addGsapClipTrack({
        projectId,
        sheetId: sheet.address.sheetId,
        objectKey: 'GSAP / Intro' as $IntentionalAny,
        gsapAnimationId: 'intro',
        start: 0,
        duration: 2,
        cycleDuration: 0.5,
      })
    })
    const object = `${projectId}::Sheet::GSAP / Intro`
    const clips = () => ok(run('describeObject', {object})).clips
    expect(clips()).toEqual([
      {
        library: 'gsap',
        start: 0,
        duration: 2,
        cycleDuration: 0.5,
        ease: 'linear',
      },
    ])

    const res = ok(run('setEasing', {object, easing: 'cubicOut'}))
    expect(res.edit).toBe('GSAP / Intro: cubicOut on the clip')
    expect(clips()[0].ease).toBe('cubicOut')

    expect(err(run('setEasing', {object, easing: 'backOut'})).code).toBe(
      'OUT_OF_RANGE',
    )
    expect(err(run('setEasing', {object, easing: 'bounce'})).code).toBe(
      'UNSUPPORTED',
    )
    expect(
      err(run('setEasing', {object: box, easing: 'linear'})),
    ).toMatchObject({code: 'INVALID_ARGS', path: 'propPath'})
  })

  test('a later batch joins the preview, keeping keyframe ids', async () => {
    const {box, studio} = await setup()
    ok(
      run('animateProp', {
        object: box,
        propPath: 'opacity',
        keyframes: [
          {time: 0, value: 0},
          {time: 1, value: 1},
        ],
      }),
    )
    const first = ok(run('getTrack', {object: box, propPath: 'opacity'}))
    const ids = first.keyframes.map((k: R) => k.id)

    ok(
      run('setEasing', {
        object: box,
        propPath: 'opacity',
        keyframeIds: [ids[0]],
        easing: 'easeOut',
      }),
    )
    const second = ok(run('getTrack', {object: box, propPath: 'opacity'}))
    expect(second.keyframes.map((k: R) => k.id)).toEqual(ids)
    expect(second.keyframes[0].easingToNext).toBe('easeOut')

    const preview = ok(run('getPreview'))
    expect(preview.edits.map((e: R) => e.tool)).toEqual([
      'animateProp',
      'setEasing',
    ])
    expect(getAiPreviewSession(studio).edits).toHaveLength(2)
  })

  test('commit is one undo step', async () => {
    const {box, snapshot, studio} = await setup()
    const before = snapshot()
    ok(
      run('animateProp', {
        object: box,
        propPath: 'opacity',
        keyframes: [
          {time: 0, value: 0},
          {time: 0.5, value: 1},
        ],
      }),
    )
    ok(run('setStatic', {object: box, propPath: 'light.intensity', value: 3}))
    const previewed = snapshot()
    expect(getAiPreviewSession(studio).commit()).toBe(true)
    expect(snapshot()).toEqual(previewed)
    expect(getAiPreviewSession(studio).hasPending).toBe(false)
    studio.undo()
    expect(snapshot()).toEqual(before)
    studio.redo()
    expect(snapshot()).toEqual(previewed)
  })

  test('a failing edit leaves the pending preview as it was', async () => {
    const {box, snapshot} = await setup()
    ok(run('setStatic', {object: box, propPath: 'opacity', value: 0.5}))
    const previewed = snapshot()
    err(run('setStatic', {object: box, propPath: 'opacity', value: 5}))
    expect(snapshot()).toEqual(previewed)
    expect(ok(run('getPreview')).edits).toHaveLength(1)
  })

  test('setStatic refuses an animated prop; clearAnimation makes it static', async () => {
    const {box} = await setup()
    ok(
      run('animateProp', {
        object: box,
        propPath: 'opacity',
        keyframes: [
          {time: 0, value: 0.2},
          {time: 1, value: 0.8},
        ],
      }),
    )
    expect(
      err(run('setStatic', {object: box, propPath: 'opacity', value: 0.5}))
        .code,
    ).toBe('PROP_IS_ANIMATED')
    const cleared = ok(
      run('clearAnimation', {object: box, propPath: 'opacity', value: 0.4}),
    )
    expect(cleared.destructive).toBe(true)
    expect(ok(run('getPreview')).summary).toMatch(/\[destructive\]/)
    expect(
      ok(run('getTrack', {object: box, propPath: 'opacity'})),
    ).toMatchObject({animated: false, value: 0.4})
  })

  test('animateProp grows the sequence; shift, scale and delete keyframes', async () => {
    const {box, projectId} = await setup()
    const lengthBefore = (ok(run('listProjects')) as unknown as R[]).find(
      (p) => p.projectId === projectId,
    )!.sheets[0].sequence.length
    ok(
      run('animateProp', {
        object: box,
        propPath: 'opacity',
        keyframes: [
          {time: 1, value: 0},
          {time: 2, value: 1},
        ],
      }),
    )
    ok(run('shiftKeyframes', {object: box, scale: 2, origin: 1, by: 0.5}))
    let track = ok(run('getTrack', {object: box, propPath: 'opacity'}))
    expect(track.keyframes.map((k: R) => k.time)).toEqual([1.5, 3.5])

    ok(
      run('shiftKeyframes', {
        object: box,
        propPath: 'opacity',
        by: lengthBefore,
      }),
    )
    track = ok(run('getTrack', {object: box, propPath: 'opacity'}))
    expect(track.keyframes.map((k: R) => k.time)).toEqual([
      1.5 + lengthBefore,
      3.5 + lengthBefore,
    ])
    expect(track.sequenceLength).toBeCloseTo(3.5 + lengthBefore)

    const del = ok(
      run('deleteKeyframes', {
        object: box,
        propPath: 'opacity',
        range: [0, 2 + lengthBefore],
      }),
    )
    expect(del.destructive).toBe(true)
    track = ok(run('getTrack', {object: box, propPath: 'opacity'}))
    expect(track.keyframes).toHaveLength(1)

    expect(
      err(run('shiftKeyframes', {object: box, propPath: 'opacity', by: -100}))
        .code,
    ).toBe('OUT_OF_RANGE')
  })
})

describe('easing', () => {
  test('presets resolve by name, case and punctuation aside', () => {
    expect(resolveEasing('easeInOut', 'e')).toEqual({
      kind: 'bezier',
      bezier: [0.42, 0, 0.58, 1],
      name: 'easeInOut',
    })
    expect(resolveEasing('ease-in-out', 'e')).toMatchObject({
      name: 'easeInOut',
    })
    expect(resolveEasing('Back Out', 'e')).toMatchObject({
      bezier: BEZIER_PRESETS.backOut,
    })
    expect(resolveEasing('hold', 'e')).toEqual({kind: 'hold'})
    expect(resolveEasing('bounce', 'e')).toEqual({
      kind: 'ease',
      ease: {type: 'bounce', count: 3, height: 0.25},
      name: 'bounce',
    })
    expect(resolveEasing('Soft Spring', 'e')).toMatchObject({
      name: 'softSpring',
    })
    expect(resolveEasing('elastic.out', 'e')).toMatchObject({name: 'elastic'})
    expect(resolveEasing({type: 'spring', bounce: 0.3}, 'e')).toMatchObject({
      ease: {type: 'spring', bounce: 0.3},
    })
    expect(() => resolveEasing({type: 'spring', bounce: 2}, 'e')).toThrow(
      /Not a valid spring/,
    )
    expect(resolveEasing([0.1, 0.2, 0.3, 0.4], 'e')).toMatchObject({
      bezier: [0.1, 0.2, 0.3, 0.4],
    })
    expect(() => resolveEasing([2, 0, 0, 1], 'e')).toThrow(/between 0 and 1/)
    for (const name of [
      'linear',
      'easeIn',
      'easeOut',
      'backIn',
      'backOut',
      'backInOut',
      'quadOut',
      'cubicInOut',
      'expoIn',
    ]) {
      expect(BEZIER_PRESETS[name]).toHaveLength(4)
    }
  })

  test('a project preset resolves by name', () => {
    setCodeEasePresets({
      'Pop 1': {type: 'spring', bounce: 0.4},
      'Pop 2': [0.2, 0.9, 0.3, 1.1],
    })
    try {
      expect(resolveEasing('pop 1', 'e')).toMatchObject({
        kind: 'ease',
        name: 'Pop 1',
      })
      expect(resolveEasing('Pop 2', 'e')).toMatchObject({
        bezier: [0.2, 0.9, 0.3, 1.1],
      })
      expect(() => resolveEasing('Pop 3', 'e')).toThrow(/Unknown easing/)
    } finally {
      setCodeEasePresets({})
    }
  })

  testFull(
    'a spring stays one tween, and another easing replaces it',
    async () => {
      const {box} = await setup()
      const prop = {object: box, propPath: 'light.intensity'}
      ok(
        run('animateProp', {
          ...prop,
          keyframes: [
            {time: 0, value: 0, easing: 'spring'},
            {time: 1, value: 10},
          ],
        }),
      )
      const easings = () =>
        ok(run('getTrack', prop)).keyframes.map((k: any) => k.easingToNext)
      const at = (time: number) =>
        ok(
          run('sampleValues', {
            object: box,
            propPaths: [prop.propPath],
            times: [time],
          }),
        ).values[prop.propPath][0]

      expect(easings()).toEqual(['spring', null])
      expect(at(0.26)).toBeGreaterThan(11)

      ok(run('setEasing', {...prop, easing: {type: 'spring', bounce: 0.1}}))
      expect(easings()).toEqual([{type: 'spring', bounce: 0.1}, null])
      ok(run('setEasing', {...prop, easing: 'linear'}))
      expect(easings()).toEqual(['linear', null])
      expect(at(0.5)).toBeCloseTo(5, 2)
    },
  )

  testFull(
    'easing only on the last keyframe is refused, not dropped',
    async () => {
      const {box} = await setup()
      const fade = (first?: string) =>
        run('animateProp', {
          object: box,
          propPath: 'opacity',
          keyframes: [
            {time: 0, value: 0, ...(first ? {easing: first} : {})},
            {time: 1, value: 1, easing: 'easeOut'},
          ],
        })
      expect(err(fade())).toMatchObject({
        code: 'INVALID_ARGS',
        path: 'keyframes.1.easing',
      })
      ok(fade('easeOut'))
    },
  )
})

describeFull('UI tools', () => {
  test('scrub moves the playhead, select sets the outline selection', async () => {
    const {projectId, box} = await setup()
    expect(ok(run('scrub', {projectId, time: 0.25})).position).toBe(0.25)
    expect(ok(run('pause', {projectId})).paused).toBe(true)
    ok(run('select', {objects: [box]}))
    const described = ok(run('describeProject', {projectId}))
    expect(described.selection).toEqual([box])
    expect(err(run('scrub', {projectId, time: 1e6})).code).toBe('OUT_OF_RANGE')
  })
})

describe('gradients', () => {
  const red = {r: 1, g: 0, b: 0, a: 1}
  const blue = {r: 0, g: 0, b: 1, a: 1}

  test('describes, checks and sets one', async () => {
    const {sheet, projectId} = await setup()
    const sky = sheet.publicApi.object('Sky', {
      colors: t.gradient([
        {color: '#ff0000', at: 0},
        {color: '#0000ff', at: 1},
      ]),
    })
    const object = `${projectId}::Sheet::Sky`
    const set = (value: unknown) =>
      run('setStatic', {object, propPath: 'colors', value})
    const [described] = ok(run('describeObject', {object})).props
    expect(described).toMatchObject({
      type: 'gradient',
      default: [
        {color: red, at: 0},
        {color: blue, at: 1},
      ],
      format: expect.stringContaining('2 or more'),
    })

    ok(
      set([
        {color: '#0000ff', at: 1},
        {color: red, at: 0},
        {color: '#fff', at: 0.5},
      ]),
    )
    expect(`${sky.value.colors}`).toBe('#ff0000 0%, #ffffff 50%, #0000ff 100%')

    for (const value of [
      '#ff0000',
      [{color: red, at: 0}],
      [
        {color: red, at: 0},
        {color: blue, at: 100},
      ],
      [
        {color: red, at: 0},
        {color: {r: 0, g: 0, b: 255, a: 1}, at: 1},
      ],
    ]) {
      const error = err(set(value))
      expect(error).toMatchObject({code: 'INVALID_VALUE'})
      expect(error.hint).toMatch(/from 0 to 1/)
    }
  })
})

describe('shared objects', () => {
  async function setupShared() {
    const s = await setup()
    const {sheet, project, projectId} = s
    const config = {roughness: t.number(0.5), tint: t.rgba()}
    const a = sheet.publicApi.object('Car', config, {shared: true})
    const b = project
      .sheet('Other')
      .object('Props / Car', config, {shared: 'Car'})
    return {...s, a, b, car: `${projectId}::Sheet::Car`}
  }

  test('setStatic changes the shared value and says where else it shows', async () => {
    const {a, b, car} = await setupShared()
    const set = {object: car, propPath: 'roughness', value: 0.2}
    expect(ok(run('setStatic', set)).edit).toBe(
      'Car / roughness: set to 0.2 (shared: also changes Other / Props / Car)',
    )
    expect([a.value.roughness, b.value.roughness]).toEqual([0.2, 0.2])
  })

  test('thisSheetOnly keeps the change on the sheet, and later edits too', async () => {
    const {a, b, car} = await setupShared()
    const set = {object: car, propPath: 'roughness', value: 0.2}
    expect(ok(run('setStatic', {...set, thisSheetOnly: true})).edit).toBe(
      'Car / roughness: set to 0.2',
    )
    ok(run('setStatic', {...set, value: 0.3}))
    expect([a.value.roughness, b.value.roughness]).toEqual([0.3, 0.5])

    const described = ok(run('describeObject', {object: car}))
    expect(described.sharedWith).toEqual(['Other / Props / Car'])
    expect(described.props.map((p: R) => [p.path, p.shared])).toEqual([
      ['roughness', 'overridden'],
      ['tint', true],
    ])
  })

  test('objects that share nothing say nothing about it', async () => {
    const {box} = await setupShared()
    const described = ok(run('describeObject', {object: box}))
    expect(described).not.toHaveProperty('sharedWith')
    expect(described.props[0]).not.toHaveProperty('shared')
  })
})

describeFull('animation clips', () => {
  const keys = (...ks: Array<[number, number]>) =>
    ks.map(([time, value]) => ({time, value, easing: 'linear'}))

  /** `Orbit.light.intensity` goes from 10 to 50 in 4 seconds. */
  async function setupClips() {
    const s = await setup()
    s.sheet.publicApi.object('Orbit', {
      opacity: 1,
      light: {intensity: 1},
    })
    const orbit = `${s.projectId}::Sheet::Orbit`
    ok(
      run('animateProp', {
        object: orbit,
        propPath: 'light.intensity',
        keyframes: keys([0, 10], [4, 50]),
      }),
    )
    const source = {sheetId: 'Sheet', objectKey: 'Orbit'}
    const add = (extra: R = {}) =>
      run('addClip', {object: s.box, source, start: 2, ...extra})
    const clips = () =>
      ok(run('describeObject', {object: s.box})).animationClips as R[]
    const sample = (...times: number[]) =>
      ok(
        run('sampleValues', {
          object: s.box,
          propPaths: ['light.intensity'],
          times,
        }),
      ).values['light.intensity']
    return {...s, orbit, source, add, clips, sample}
  }

  test('moves an object along a path, which has no keyframes of its own', async () => {
    const {sheet, projectId} = await setup()
    sheet.publicApi.object('Camera', {position: {x: 0, y: 0, z: 0}})
    sheet.publicApi.object('Fly', {
      path: t.path({
        points: [
          [0, 0, 0],
          [8, 0, 0],
        ],
      }),
    })
    const camera = `${projectId}::Sheet::Camera`
    const fly = `${projectId}::Sheet::Fly`
    const source = {sheetId: 'Sheet', objectKey: 'Fly'}
    const add = (object: string, path: string) =>
      run('addClip', {object, source: {...source, path}, start: 1})

    expect(ok(add(camera, 'path')).edit).toMatch(/Fly/)
    expect(err(add(camera, 'nope')).code).toBe('UNSUPPORTED')
    expect(
      ok(
        run('sampleValues', {
          object: camera,
          propPaths: ['position.x'],
          times: [0, 60],
        }),
      ).values['position.x'],
    ).toEqual([0, 8])
    expect(
      ok(
        run('sampleValues', {
          object: camera,
          propPaths: ['position'],
          times: [0, 60],
        }),
      ).values.position,
    ).toEqual([
      {x: 0, y: 0, z: 0},
      {x: 8, y: 0, z: 0},
    ])
    expect(
      ok(run('describeObject', {object: camera})).animationClips[0].source,
    ).toEqual({...source, path: 'path'})
    run('scrub', {projectId, sheetId: 'Sheet', time: 2})
    expect(
      ok(run('setStatic', {object: camera, propPath: 'position.y', value: 3}))
        .edit,
    ).toMatch(/does not show now\. Driven by clip: Sheet \/ Fly/)
    expect(
      err(
        run('animateProp', {
          object: fly,
          propPath: 'path',
          keyframes: [{time: 0, value: 1}],
        }),
      ),
    ).toMatchObject({
      code: 'NOT_SEQUENCABLE',
      hint: expect.stringMatching(/addClip/),
    })
  })

  test('changes only the fields of a path that it is given', async () => {
    const {sheet, projectId} = await setup()
    sheet.publicApi.object('Statue', {position: {x: 0, y: 5, z: 0}})
    sheet.publicApi.object('Fly', {
      path: t.path({
        points: [
          [0, 0, 0],
          [4, 0, 0],
          [8, 0, 0],
        ],
        look: [{to: 'ahead'}],
        easeIn: 0,
        easeOut: 0,
      }),
    })
    const object = `${projectId}::Sheet::Fly`
    const set = (value: unknown) =>
      run('setStatic', {object, propPath: 'path', value})
    const read = () => ok(run('describeObject', {object})).props[0] as R

    expect(read().pathTimes).toEqual({
      points: {p1: 0, p2: 0.5, p3: 1},
      look: {k1: 0},
    })
    const {points} = read().value
    expect(ok(set({lean: 0.3})).edit).toBe(
      'Fly / path: set to a path of 3 points that looks ahead at 0',
    )
    expect(read().value).toMatchObject({lean: 0.3, points})

    const statue = {type: 'object', key: 'Statue'}
    expect(
      ok(
        set({
          look: [
            {id: 'k1', after: 'p1', k: 0, to: 'ahead', ease: 'easeOut'},
            {time: 0.75, to: statue},
          ],
        }),
      ).edit,
    ).toMatch(
      'that looks ahead at 0, turns gradually to look at Statue at 0.75',
    )
    expect(read().value.look).toEqual([
      {
        id: 'k1',
        after: 'p1',
        k: 0,
        to: {type: 'ahead'},
        ease: [0, 0, 0.58, 1],
      },
      {id: 'k2', after: 'p2', k: 0.5, to: statue},
    ])
    ok(
      set({points: [points[0], {...points[1], at: 0.2, hold: 0.4}, points[2]]}),
    )
    expect(read().pathTimes).toMatchObject({
      points: {p2: 0.2},
      look: {k2: expect.closeTo(0.6)},
    })
  })

  test('reads values that come as JSON text', async () => {
    const {sheet, projectId, box} = await setup()
    sheet.publicApi.object('Fly', {
      position: {x: 0, y: 0},
      title: 'a',
      path: t.path({
        points: [
          [0, 0, 0],
          [4, 0, 0],
        ],
      }),
    })
    const object = `${projectId}::Sheet::Fly`
    const set = (propPath: string, value: string) =>
      ok(run('setStatic', {object, propPath, value}))
    set('path', '{"lean": 0.5}')
    set('position', '{"y": 3}')
    set('title', '12')
    const {props} = ok(run('describeObject', {object}))
    expect(props.map((p: R) => p.value.lean ?? p.value)).toEqual([
      0,
      3,
      '12',
      0.5,
    ])
    expect(
      err(run('setStatic', {object: box, propPath: 'opacity', value: 'half'}))
        .message,
    ).toBe('Expected a finite number')
  })

  test('says what is wrong with a path, instead of leaving it out', async () => {
    const {sheet, projectId} = await setup()
    sheet.publicApi.object('Fly', {
      path: t.path({
        points: [
          [0, 0, 0],
          [4, 0, 0],
          [8, 0, 0],
        ],
      }),
    })
    const object = `${projectId}::Sheet::Fly`
    const wrong = (value: unknown) => {
      const {path, hint} = err(
        run('setStatic', {object, propPath: 'path', value}),
      )
      return [path, hint]
    }
    const [a, b, c] = [
      {id: 'p1', pos: [0, 0, 0]},
      {id: 'p2', pos: [4, 0, 0]},
      {id: 'p3', pos: [8, 0, 0]},
    ]
    const look = (key: R) => wrong({look: [{after: 'p1', k: 0, ...key}]})[0]
    const all = 'points is replaced whole: give all of them.'
    expect(wrong(3)[0]).toBe('value')
    expect(wrong({speed: 2})).toEqual([
      'value.speed',
      expect.stringMatching(/easeIn/),
    ])
    expect(wrong({points: [a]})).toEqual(['value.points', all])
    expect(wrong({points: [a, {id: 'p2', x: 3}, c]})[0]).toBe(
      'value.points.1.x',
    )
    expect(wrong({points: [a, b, b]})[0]).toBe('value.points.2.id')
    expect(wrong({points: [a, {...b, at: 4}, c]})[0]).toBe('value.points.1.at')
    expect(
      wrong({points: [a, {...b, at: 0.6}, {...c, at: 0.3}, {pos: [9, 0, 0]}]}),
    ).toEqual(['value.points.2.at', undefined])
    expect(wrong({look: [{after: 'p9', k: 0, to: 'ahead'}]})).toEqual([
      'value.look.0.after',
      expect.stringMatching(/p1, p2, p3/),
    ])
    expect(look({to: {type: 'object', key: 'Flyer'}})).toBe(
      'value.look.0.to.key',
    )
    expect(look({to: {type: 'point'}})).toBe('value.look.0.to.pos')
    expect(look({to: 'statue'})).toBe('value.look.0.to')
    expect(look({to: 'ahead', ease: 'wobbly'})).toBe('value.look.0.ease')
    expect(look({to: 'ahead', time: 0.5})).toBe('value.look.0.time')
    expect(getAiPreviewSession(getStudio()).hasPending).toBe(false)
  })

  test('adds a clip, describes it and samples it', async () => {
    const {add, clips, sample, orbit, box} = await setupClips()
    const res = ok(add())
    expect(res.edit).toBe('Box: play Sheet / Orbit, 2s to 6s')
    expect(clips()).toEqual([
      {
        clipId: expect.any(String),
        source: {sheetId: 'Sheet', objectKey: 'Orbit'},
        start: 2,
        duration: 4,
        mode: 'replace',
        sourceStart: 0,
        sourceEnd: 4,
      },
    ])
    expect(sample(0, 2, 4, 9)).toEqual([10, 10, 30, 50])
    expect(ok(run('describeObject', {object: orbit})).playedByClips).toEqual([
      'Sheet / Box',
    ])
    const intensity = ok(run('describeObject', {object: box})).props.find(
      (p: R) => p.path === 'light.intensity',
    )
    expect(intensity.atPlayhead).toBe('Driven by clip: Sheet / Orbit')
  })

  test('an add clip is sampled on top of the static value', async () => {
    const {add, sample, sheet} = await setupClips()
    ok(add({mode: 'add'}))
    expect(sample(0, 4, 9)).toEqual([1, 21, 41])
    // Wherever the playhead is
    sheet.publicApi.sequence.position = 4
    expect(sample(0, 4, 9)).toEqual([1, 21, 41])
  })

  test('changes a clip, stops its loop, and removes it', async () => {
    const {add, clips, box, sample} = await setupClips()
    ok(add({cycleDuration: 1}))
    const {clipId} = clips()[0]
    const change = (extra: R) =>
      ok(run('updateClip', {object: box, clipId, ...extra}))
    change({start: 1, duration: 2, sourceEnd: 2})
    change({cycleDuration: null})
    expect(clips()[0]).toMatchObject({start: 1, duration: 2, sourceEnd: 2})
    expect(clips()[0]).not.toHaveProperty('cycleDuration')
    expect(sample(3)).toEqual([30])

    const res = ok(run('removeClip', {object: box, clipId}))
    expect(res.destructive).toBe(true)
    expect(clips()).toBeUndefined()
  })

  test('says which clips an edit to their source changes', async () => {
    const {add, orbit} = await setupClips()
    ok(add())
    const res = ok(
      run('shiftKeyframes', {
        object: orbit,
        propPath: 'light.intensity',
        by: 1,
      }),
    )
    expect(res.edit).toMatch('(also changes 1 clip: Sheet / Box)')
  })

  test('explains what is wrong', async () => {
    const {add, box} = await setupClips()
    const nothing = err(add({source: {sheetId: 'Sheet', objectKey: 'Nope'}}))
    expect(nothing).toMatchObject({code: 'NOT_ANIMATED', path: 'source'})
    expect(nothing.hint).toMatch('Sheet / Orbit')
    expect(err(add({sourceStart: 3, sourceEnd: 1})).code).toBe('INVALID_ARGS')
    expect(err(run('removeClip', {object: box, clipId: 'nope'})).code).toBe(
      'CLIP_NOT_FOUND',
    )
    ok(add())
    const {clipId} = (
      ok(run('describeObject', {object: box})).animationClips as R[]
    )[0]
    expect(err(run('updateClip', {object: box, clipId})).code).toBe(
      'INVALID_ARGS',
    )
  })

  test('a clip edited in a variant leaves the default one alone', async () => {
    const {add, clips, box, sheet, projectId} = await setupClips()
    sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
    ok(add())
    const {clipId} = clips()[0]
    ok(run('showVariant', {projectId, variant: 'mobile'}))
    ok(run('updateClip', {object: box, clipId, start: 5}))
    expect(clips()[0].start).toBe(5)
    ok(run('showVariant', {projectId, variant: 'default'}))
    expect(clips()[0].start).toBe(2)
  })
})

describe('custom prop types', () => {
  const setupCustom = async () => {
    const {sheet, projectId, ticker} = await setup()
    const obj = sheet.publicApi.object('Custom', {
      dial: t.custom('acme/dial', {
        extends: t.number(1),
        sanitize: (n) => (n < 0 ? undefined : n),
      }),
      stops: t.custom('acme/stops', {
        default: [0, 1],
        sanitize: (json) => (Array.isArray(json) ? json : undefined),
        format: '[from, to]',
      }),
    })
    return {obj, ticker, object: `${projectId}::Sheet::Custom`}
  }

  test('are described by name and format, and set as values or JSON text', async () => {
    const {obj, ticker, object} = await setupCustom()
    const {props} = ok(run('describeObject', {object}))
    expect(props[0]).toMatchObject({type: 'number', custom: 'acme/dial'})
    expect(props[1]).toMatchObject({
      type: 'custom',
      custom: 'acme/stops',
      format: '[from, to]',
      default: [0, 1],
    })
    ok(run('setStatic', {object, propPath: 'dial', value: 4}))
    ok(run('setStatic', {object, propPath: 'stops', value: [2, 3]}))
    ticker.tick()
    expect(obj.value).toEqual({dial: 4, stops: [2, 3]})
    ok(run('setStatic', {object, propPath: 'stops', value: '[4, 5]'}))
    ticker.tick()
    expect(obj.value.stops).toEqual([4, 5])
  })

  test('a value sanitize refuses is an error with the format', async () => {
    const {object} = await setupCustom()
    expect(
      err(run('setStatic', {object, propPath: 'stops', value: 'red'})),
    ).toMatchObject({code: 'INVALID_VALUE', hint: 'Format: [from, to]'})
    expect(
      err(run('setStatic', {object, propPath: 'dial', value: -1})).code,
    ).toBe('INVALID_VALUE')
  })

  testFull('can be animated', async () => {
    const {object} = await setupCustom()
    ok(
      run('animateProp', {
        object,
        propPath: 'stops',
        keyframes: [
          {time: 0, value: [0, 1]},
          {time: 1, value: [2, 3]},
        ],
      }),
    )
    const track = ok(run('getTrack', {object, propPath: 'stops'}))
    expect(track.keyframes.map((k: R) => k.value)).toEqual([
      [0, 1],
      [2, 3],
    ])
  })
})
