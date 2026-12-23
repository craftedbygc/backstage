/*
 * @jest-environment jsdom
 *
 * Editing the props that several selected objects have in common.
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {types as t} from '@unseenco/backstage/coreExports'
import {val} from '@unseenco/backstage/dataverse'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import {createCommonProps} from './createCommonProps'
import {findCommonProps} from './findCommonProps'

type Json = Record<string, $IntentionalAny>

const isLite = process.env.BACKSTAGE_LITE_TEST === '1'
const testFull = isLite ? test.skip : test

/** An object's tracks, from `{x: [[position, value], …]}`. */
const tracks = (keyframes: Json, clips: Json = {}): Json => {
  const out: Json = {trackIdByPropPath: {}, trackData: {...clips}}
  for (const [prop, keys] of Object.entries(keyframes)) {
    out.trackIdByPropPath[JSON.stringify([prop])] = `track-${prop}`
    out.trackData[`track-${prop}`] = {
      type: 'BasicKeyframedTrack',
      keyframes: keys.map(([position, value]: number[], i: number) => ({
        id: `${prop}${i}`,
        position,
        value,
        handles: [1, 1, 0, 0],
        connectedRight: true,
      })),
    }
  }
  return out
}

const sheetWith = (tracksByObject: Json, byObject: Json = {}): Json => ({
  staticOverrides: {byObject},
  sequencesById: {
    default: {
      type: 'PositionalSequence',
      length: 10,
      subUnitsPerUnit: 60,
      tracksByObject,
    },
  },
})

const props = {
  x: 0,
  opacity: t.number(1, {range: [0, 1]}),
  position: {x: 0, y: 0},
}

async function setup(sheetsById: Json = {}) {
  const {projectPublic, studio, project} = await setupTestProject({
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: [],
    sheetsById,
  } as $IntentionalAny)
  const sheet = projectPublic.sheet('Scene')
  const add = (key: string, options = {}, own: Json = props) =>
    privateAPI(sheet.object(key, own, options))

  const stops: Array<() => void> = []
  const toolsOf = (objects: SheetObject[], ...path: string[]) => {
    const common = createCommonProps(objects)
    let propConfig: $IntentionalAny = findCommonProps(
      objects.map(({template}) => val(template.configPointer)),
    )
    let pointer: $IntentionalAny = objects[0].propsP
    for (const key of path) {
      propConfig = propConfig.props[key]
      pointer = pointer[key]
    }
    const toolsD: $IntentionalAny =
      propConfig.type === 'compound'
        ? common.getCompoundTools(pointer, propConfig)
        : common.getSimpleTools(pointer, propConfig)
    stops.push(toolsD.keepHot())
    return () => toolsD.getValue()
  }
  const read = (objects: SheetObject[], ...path: string[]) =>
    objects.map((obj) =>
      path.reduce(
        (value, key) => value?.[key],
        val(val(obj.getValues())) as $IntentionalAny,
      ),
    )
  const state = () =>
    val(studio.atomP.historic.coreByProject[project.address.projectId])
      .sheetsById as Json
  const setAt = (obj: SheetObject, key: string, value: unknown) =>
    studio.transaction((api) =>
      api.set((obj.propsP as $IntentionalAny)[key], value),
    )
  return {studio, projectPublic, sheet, add, toolsOf, read, state, setAt, stops}
}

const labels = (tools: $IntentionalAny) =>
  tools.contextMenuItems
    .map((item: $IntentionalAny) => item.label)
    .filter((label: string) => !label.startsWith('Revert'))

const choose = (tools: $IntentionalAny, label: string) =>
  tools.contextMenuItems
    .find((item: $IntentionalAny) => item.label === label)
    .callback()

/** Waits for what renders from a prism, which updates in a microtask. */
const settle = (edit: () => void) =>
  act(async () => {
    edit()
    getCoreTicker().tick()
  })

/** Renders the mark. */
const showMark = (tools: $IntentionalAny) => {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
  const el = document.createElement('div')
  const root = createRoot(el)
  act(() =>
    root.render(
      React.createElement(React.Fragment, null, tools.controlIndicators),
    ),
  )
  const button = () => el.querySelector('button')
  return {
    label: () => button()?.getAttribute('aria-label') ?? undefined,
    isDiamond: () => !!el.querySelector('[data-seq]'),
    click: () => settle(() => button()!.click()),
    remove: () => act(() => root.unmount()),
  }
}

describe('props that several objects have in common', () => {
  test('a drag moves each by the same amount, in one undo step', async () => {
    const {add, toolsOf, read, setAt, studio} = await setup()
    const objects = [add('A'), add('B'), add('C')]
    setAt(objects[0], 'x', 1)
    setAt(objects[1], 'x', 5)
    const tools = toolsOf(objects, 'x')
    expect(tools().mixed).toBe(true)

    tools().temporarilyChangeEach((v: number) => v + 1)
    tools().temporarilyChangeEach((v: number) => v + 10)
    expect(read(objects, 'x')).toEqual([11, 15, 10])
    tools().permanentlyChangeEach((v: number) => v + 20)
    expect(read(objects, 'x')).toEqual([21, 25, 20])

    studio.undo()
    expect(read(objects, 'x')).toEqual([1, 5, 0])
    studio.redo()
    expect(read(objects, 'x')).toEqual([21, 25, 20])
  })

  test('typing sets them all, and Escape puts each back', async () => {
    const {add, toolsOf, read, setAt} = await setup()
    const objects = [add('A'), add('B')]
    setAt(objects[0], 'x', 1)
    const tools = toolsOf(objects, 'x')

    tools().temporarilySetValue(3)
    expect(read(objects, 'x')).toEqual([3, 3])
    tools().discardTemporaryValue()
    expect(read(objects, 'x')).toEqual([1, 0])
    tools().permanentlySetValue(4)
    expect(read(objects, 'x')).toEqual([4, 4])
    expect(tools().mixed).toBe(false)
  })

  test('each value stays in its own range', async () => {
    const {add, toolsOf, read, setAt} = await setup()
    const wide = {x: 0, opacity: t.number(1, {range: [0, 5]})}
    const objects = [add('A'), add('B', {}, wide)]
    setAt(objects[0], 'opacity', 0.5)
    const tools = toolsOf(objects, 'opacity')

    tools().temporarilyChangeEach((v: number) => v + 3)
    expect(read(objects, 'opacity')).toEqual([1, 4])
    // From where it started, not from where it was held
    tools().permanentlyChangeEach((v: number) => v - 0.25)
    expect(read(objects, 'opacity')).toEqual([0.25, 0.75])
  })

  test('objects that share a value move once', async () => {
    const {add, toolsOf, read, setAt, projectPublic} = await setup()
    const a = add('A', {shared: 'Same'})
    const b = privateAPI(
      projectPublic.sheet('Other').object('B', props, {shared: 'Same'}),
    ) as $IntentionalAny as SheetObject
    const objects = [a, b, add('C')]
    setAt(a, 'x', 2)
    expect(read(objects, 'x')).toEqual([2, 2, 0])

    toolsOf(objects, 'x')().permanentlyChangeEach((v: number) => v + 1)
    expect(read(objects, 'x')).toEqual([3, 3, 1])
  })

  testFull('writes keyframes where sequenced, static elsewhere', async () => {
    const {add, toolsOf, read, state, sheet, studio} = await setup({
      Scene: sheetWith({
        A: tracks({
          x: [
            [0, 0],
            [4, 40],
          ],
        }),
      }),
    })
    const objects = [add('A'), add('B')]
    sheet.sequence.position = 2
    const tools = toolsOf(objects, 'x')
    expect(tools().type).toBe('Sequenced')
    const [before] = read(objects, 'x')

    tools().permanentlyChangeEach((v: number) => v + 7)
    expect(read(objects, 'x')).toEqual([before + 7, 7])
    const keyframes = () =>
      state().Scene.sequencesById.default.tracksByObject.A.trackData['track-x']
        .keyframes.length
    expect(keyframes()).toBe(3)
    expect(state().Scene.staticOverrides.byObject).toEqual({B: {x: 7}})
    studio.undo()
    expect(keyframes()).toBe(2)
    expect(read(objects, 'x')).toEqual([before, 0])
  })

  testFull('leaves out a prop that a clip drives', async () => {
    const {add, toolsOf, read, sheet} = await setup({
      Moves: sheetWith({
        Orbit: tracks({
          x: [
            [0, 100],
            [4, 100],
          ],
        }),
      }),
      Scene: sheetWith({
        A: tracks(
          {},
          {
            clip: {
              type: 'SequenceClipTrack',
              source: {sheetId: 'Moves', objectKey: 'Orbit'},
              start: 0,
              duration: 4,
            },
          },
        ),
      }),
    })
    const objects = [add('A'), add('B'), add('C')]
    sheet.sequence.position = 2
    const tools = toolsOf(objects, 'x')
    expect(tools()).toMatchObject({
      value: 0,
      mixed: false,
      clipNote: {mode: 'add', label: 'Not edited: A, driven by a clip'},
    })
    tools().permanentlySetValue(5)
    expect(read(objects, 'x')).toEqual([100, 5, 5])

    choose(tools(), 'Sequence')
    expect(objects.map((o) => toolsOf([o], 'x')().type)).toEqual([
      'Static',
      'Sequenced',
      'Sequenced',
    ])
    expect(toolsOf([objects[0]], 'x')().clipNote.mode).toBe('replace')
  })

  test('resets them all at once', async () => {
    const {add, toolsOf, read, setAt, studio} = await setup()
    const objects = [add('A'), add('B'), add('C')]
    setAt(objects[0], 'x', 1)
    setAt(objects[1], 'x', 2)
    const tools = toolsOf(objects, 'x')
    expect(labels(tools())).toContain('Reset to default')

    choose(tools(), 'Reset to default')
    expect(read(objects, 'x')).toEqual([0, 0, 0])
    expect(labels(tools())).not.toContain('Reset to default')
    studio.undo()
    expect(read(objects, 'x')).toEqual([1, 2, 0])
  })

  testFull('the mark sequences them, then toggles keyframes', async () => {
    const {add, toolsOf, sheet, studio, stops} = await setup()
    const objects = [add('A'), add('B')]
    const tools = toolsOf(objects, 'x')
    const types = () => objects.map((o) => toolsOf([o], 'x')().type)
    const mark = showMark(tools())
    expect([mark.isDiamond(), mark.label()]).toEqual([
      false,
      'Sequence this prop',
    ])

    await mark.click()
    expect(types()).toEqual(['Sequenced', 'Sequenced'])
    await settle(() => studio.undo())
    expect(types()).not.toContain('Sequenced')
    await settle(() => studio.redo())
    expect(types()).toEqual(['Sequenced', 'Sequenced'])
    expect(mark.isDiamond()).toBe(true)

    await settle(() => {
      sheet.sequence.position = 3
      toolsOf([objects[1]], 'x')().permanentlySetValue(9)
    })
    // Only one of them has a keyframe here
    expect(mark.label()).toBe('Add keyframe at playhead')
    await mark.click()
    expect(mark.label()).toBe('Remove keyframe')
    expect(tools().nearbyKeyframes.cur).toBeTruthy()
    await mark.click()
    expect(mark.label()).toBe('Add keyframe at playhead')

    await settle(() => choose(tools(), 'Make static'))
    expect(types()).not.toContain('Sequenced')
    mark.remove()
    stops.forEach((stop) => stop())
  })

  testFull('a compound does it for every prop in it', async () => {
    const {add, toolsOf, read, setAt, studio} = await setup()
    const objects = [add('A'), add('B')]
    setAt(objects[0], 'position', {x: 1, y: 2})
    const tools = toolsOf(objects, 'position')
    expect(labels(tools())).toEqual(['Reset all to default', 'Sequence all'])

    choose(tools(), 'Sequence all')
    expect(labels(tools())).toEqual(['Reset all to default', 'Make all static'])
    choose(tools(), 'Reset all to default')
    expect(read(objects, 'position')).toEqual([
      {x: 0, y: 0},
      {x: 0, y: 0},
    ])
    expect(labels(tools())).toEqual(['Sequence all'])
    studio.undo()
    studio.undo()
    expect(read(objects, 'position')[0]).toEqual({x: 1, y: 2})
  })
  testFull('the mark of a compound is on for any keyframe in it', async () => {
    const {add, toolsOf, sheet, stops} = await setup()
    const objects = [add('A'), add('B')]
    const tools = toolsOf(objects, 'position')
    choose(tools(), 'Sequence all')
    sheet.sequence.position = 3
    const mark = showMark(tools())
    expect(mark.label()).toBe('Add keyframe at playhead')
    const hasKeyframe = (key: string) =>
      objects.map((o) => !!toolsOf([o], 'position', key)().nearbyKeyframes.cur)

    await settle(() =>
      toolsOf(objects, 'position', 'x')().permanentlySetValue(1),
    )
    expect(mark.label()).toBe('Remove keyframe')
    // As for one object, the missing ones come first
    await mark.click()
    expect([hasKeyframe('x'), hasKeyframe('y')].flat()).not.toContain(false)
    await mark.click()
    expect([hasKeyframe('x'), hasKeyframe('y')].flat()).not.toContain(true)
    mark.remove()
    stops.forEach((stop) => stop())
  })
})
