/*
 * @jest-environment jsdom
 */
// Full core plays a project's keyframes, so Studio in Lite mode must not save a
// static value under them: nobody would see it. `liteKeepsSequences.test.ts`
// has Studio Lite with core-lite.
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type * as ReactModule from 'react'
import type * as ReactDomClient from 'react-dom/client'
import type * as Dataverse from '@unseenco/backstage/dataverse'
import type * as TestUtils from '@unseenco/backstage-shared/testUtils'
import type * as Addresses from '@unseenco/backstage-shared/utils/addresses'
import type * as PropTypeUtils from '@unseenco/backstage-shared/propTypes/utils'
import type * as Revert from '@unseenco/backstage/studio/propEditors/revertPropToSavedState'
import type * as ResetMenu from '@unseenco/backstage/studio/propEditors/objectResetMenuItems'
import type * as CommonPropsModule from '@unseenco/backstage/studio/propEditors/commonProps/createCommonProps'
import type * as FindCommonProps from '@unseenco/backstage/studio/propEditors/commonProps/findCommonProps'
import type * as PrivateAPIs from '@unseenco/backstage/privateAPIs'
import type * as EditingTools from '@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp'
import type * as LiteMode from '@unseenco/backstage/studio/utils/backstageLiteMode'
import type * as LiteAnimatedProps from '@unseenco/backstage/studio/utils/liteAnimatedProps'
import type * as SharedProps from '@unseenco/backstage/studio/utils/sharedProps'

/** Stands in for the `studio-lite` package, while core stays the full one. */
let mockStudioLitePackage = false
jest.mock('@unseenco/backstage/studio/utils/backstageLiteMode', () => {
  const actual = jest.requireActual(
    '@unseenco/backstage/studio/utils/backstageLiteMode',
  )
  return {
    ...actual,
    isBackstageLiteStudioLocked: () =>
      mockStudioLitePackage || actual.isBackstageLiteStudioLocked(),
    isBackstageLiteStudio: () =>
      mockStudioLitePackage || actual.isBackstageLiteStudio(),
  }
})

// Required, not imported: imports would run before the mock above is set.
const React = require('react') as typeof ReactModule
const {act} = React
const {createRoot} = require('react-dom/client') as typeof ReactDomClient
const {prism, val} =
  require('@unseenco/backstage/dataverse') as typeof Dataverse
const {setupTestSheet} =
  require('@unseenco/backstage-shared/testUtils') as typeof TestUtils
const {encodePathToProp} =
  require('@unseenco/backstage-shared/utils/addresses') as typeof Addresses
const {getPropConfigByPath} =
  require('@unseenco/backstage-shared/propTypes/utils') as typeof PropTypeUtils
const {propCanRevertToSavedState, revertPropToSavedState} =
  require('@unseenco/backstage/studio/propEditors/revertPropToSavedState') as typeof Revert
const {getObjectResetMenuItems} =
  require('@unseenco/backstage/studio/propEditors/objectResetMenuItems') as typeof ResetMenu
const {createCommonProps} =
  require('@unseenco/backstage/studio/propEditors/commonProps/createCommonProps') as typeof CommonPropsModule
const {findCommonProps} =
  require('@unseenco/backstage/studio/propEditors/commonProps/findCommonProps') as typeof FindCommonProps
const {privateAPI} =
  require('@unseenco/backstage/privateAPIs') as typeof PrivateAPIs
const {useEditingToolsForSimplePropInDetailsPanel} =
  require('@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp') as typeof EditingTools
const {setRuntimeStudioMode} =
  require('@unseenco/backstage/studio/utils/backstageLiteMode') as typeof LiteMode
const {LITE_READ_ONLY_REASON} =
  require('@unseenco/backstage/studio/utils/liteAnimatedProps') as typeof LiteAnimatedProps
const {resetPropToDefault} =
  require('@unseenco/backstage/studio/utils/sharedProps') as typeof SharedProps

const key = 'obj' as ObjectAddressKey
const x = ['position', 'x']
const y = ['position', 'y']

async function setup() {
  const s = await setupTestSheet({
    staticOverrides: {byObject: {[key]: {position: {y: 5}}}},
    sequencesById: {
      default: {
        type: 'PositionalSequence',
        subUnitsPerUnit: 30,
        length: 10,
        tracksByObject: {
          [key]: {
            trackIdByPropPath: {[encodePathToProp(x)]: 'track'},
            trackData: {
              track: {
                type: 'BasicKeyframedTrack',
                keyframes: [1, 2].map((value, position) => ({
                  id: `kf${position}`,
                  position,
                  value,
                  connectedRight: true,
                  handles: [0.5, 1, 0.5, 0],
                  type: 'bezier',
                })),
              },
            },
          },
        },
      },
    },
  } as $IntentionalAny as SheetState_Historic)
  const current = (): $IntentionalAny =>
    val(
      s.studio.atomP.historic.coreByProject[s.sheet.address.projectId]
        .sheetsById[s.sheet.address.sheetId],
    )
  return {
    ...s,
    props: s.objPublicAPI.props.position,
    current,
    saved: current(),
    shown: () => s.objPublicAPI.value.position,
    keyframes: () =>
      current().sequencesById.default.tracksByObject[
        key
      ].trackData.track?.keyframes.map((k: $IntentionalAny) => k.value),
    staticX: () => current().staticOverrides.byObject[key]?.position?.x,
    revert: (path: string[]) =>
      s.studio.transaction(({stateEditors}) =>
        revertPropToSavedState(
          stateEditors,
          s.obj,
          path,
          getPropConfigByPath(s.obj.template.staticConfig, path)!,
        ),
      ),
  }
}

type Setup = Awaited<ReturnType<typeof setup>>

/** What the details pane has to edit a prop with. */
async function editingToolsOf(s: Setup, path: 'x' | 'y') {
  let tools: ReturnType<typeof useEditingToolsForSimplePropInDetailsPanel>
  const Probe = () => {
    tools = useEditingToolsForSimplePropInDetailsPanel(
      (s.obj.propsP as $IntentionalAny).position[path],
      s.obj,
      getPropConfigByPath(s.obj.template.staticConfig, [
        'position',
        path,
      ]) as $IntentionalAny,
    )
    return null
  }
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(React.createElement(Probe)))
  await act(async () => root.unmount())
  return tools!
}

/**
 * What "Shared props" has to edit `position.x`, which is animated in `s.obj`
 * and not in the object `Still`.
 */
function sharedPropsOf(s: Setup, withStill = true) {
  const still = privateAPI(
    s.sheet.publicApi.object('Still', {position: {x: 0, y: 0, z: 0}}),
  )
  const objects = withStill ? [s.obj, still] : [s.obj]
  const common = createCommonProps(objects)
  const {position} = findCommonProps(
    objects.map(({template}) => val(template.configPointer)),
  ).props as $IntentionalAny
  const pointer = (s.obj.propsP as $IntentionalAny).position
  const toolsD = common.getSimpleTools<number>(pointer.x, position.props.x)
  const compoundD = common.getCompoundTools(pointer, position)
  toolsD.keepHot()
  compoundD.keepHot()
  return {
    tools: () => toolsD.getValue(),
    compoundLabels: () => labels(compoundD.getValue().contextMenuItems),
    xOfBoth: () => [
      s.shown().x,
      (val(still.getValues().getValue() as $IntentionalAny) as $IntentionalAny)
        .position.x,
    ],
  }
}

const labels = (items: ReadonlyArray<object>) =>
  items.map((item) => (item as {label?: string}).label)

beforeAll(() => {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  mockStudioLitePackage = false
  setRuntimeStudioMode('full')
})

// These need full core.
const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

describeFull("full Studio with `mode: 'lite'`", () => {
  beforeEach(() => setRuntimeStudioMode('lite'))

  test('setting an animated prop edits its keyframe, which shows', async () => {
    const s = await setup()
    s.studio.transaction(({set}) => set(s.props.x, 7))
    expect(s.keyframes()).toEqual([7, 2])
    expect(s.staticX()).toBeUndefined()
    expect(s.shown().x).toBe(7)

    expect(propCanRevertToSavedState(s.obj, x)).toBe(true)
    s.revert(x)
    expect(s.keyframes()).toEqual([1, 2])
    expect(s.shown().x).toBe(1)
    expect(propCanRevertToSavedState(s.obj, x)).toBe(false)
  })

  test('unset and reset show too', async () => {
    const s = await setup()
    s.studio.transaction(({unset}) => unset(s.props.x))
    expect(s.keyframes()).toEqual([2])
    expect(s.shown().x).toBe(2)

    s.studio.transaction(({stateEditors}) =>
      resetPropToDefault(stateEditors, s.obj, x, 'default'),
    )
    expect(s.shown().x).toBe(0)
  })

  test('the prop can be edited in the details pane', async () => {
    const s = await setup()
    const tools = await editingToolsOf(s, 'x')
    expect(tools.clipNote).toBeUndefined()
    tools.permanentlySetValue(7)
    expect(s.shown().x).toBe(7)
  })

  test('"Shared props" edits keyframes, without sequencing UI', async () => {
    const s = await setup()
    const {tools, compoundLabels, xOfBoth} = sharedPropsOf(s)
    expect(tools().clipNote).toBeUndefined()
    tools().permanentlyChangeEach!((v) => v + 10)
    expect(xOfBoth()).toEqual([11, 10])
    expect(s.keyframes()).toEqual([11, 2])
    expect(tools().can).toMatchObject({makeStatic: false, sequence: false})
    expect(compoundLabels()).not.toContain('Sequence all')
  })
})

describeFull('the studio-lite package with full core', () => {
  beforeEach(() => {
    mockStudioLitePackage = true
  })

  test('nothing is saved for an animated prop', async () => {
    const s = await setup()
    s.studio.transaction(({set}) => set(s.props.x, 7))
    expect(s.current()).toEqual(s.saved)
    s.studio.transaction(({unset}) => unset(s.props.x))
    expect(s.current()).toEqual(s.saved)
    expect(s.shown().x).toBe(1)
    expect(propCanRevertToSavedState(s.obj, x)).toBe(false)
  })

  test('setting a whole compound sets only what can be seen', async () => {
    const s = await setup()
    s.studio.transaction(({set}) => set(s.props, {x: 7, y: 8, z: 9}))
    expect(s.shown()).toEqual({x: 1, y: 8, z: 9})
    expect(s.staticX()).toBeUndefined()
    expect(s.keyframes()).toEqual([1, 2])
    s.revert(y)
    expect(s.shown().y).toBe(5)
  })

  test('resetting the object leaves its keyframes', async () => {
    const s = await setup()
    const reset = prism(() => getObjectResetMenuItems(s.obj, 'default'))
      .getValue()
      .find(
        (item) => labels([item])[0] === 'Reset all to default',
      ) as $IntentionalAny
    reset.callback()
    expect(s.shown()).toEqual({x: 1, y: 0, z: 0})
    expect(s.keyframes()).toEqual([1, 2])
    expect(
      labels(prism(() => getObjectResetMenuItems(s.obj, 'default')).getValue()),
    ).not.toContain('Reset all to default')
  })

  test('"Shared props" leaves out the animated one, and says why', async () => {
    const s = await setup()
    const {tools, xOfBoth} = sharedPropsOf(s)
    expect(tools()).toMatchObject({
      value: 0,
      mixed: false,
      clipNote: {
        mode: 'add',
        label:
          'Not edited: obj, animated with keyframes. Use full Studio for those.',
      },
    })

    // Dragging
    tools().temporarilyChangeEach!((v) => v + 1)
    expect(xOfBoth()).toEqual([1, 1])
    tools().permanentlyChangeEach!((v) => v + 5)
    expect(xOfBoth()).toEqual([1, 5])
    // Typing
    tools().temporarilySetValue(6)
    expect(xOfBoth()).toEqual([1, 6])
    tools().permanentlySetValue(7)
    expect(xOfBoth()).toEqual([1, 7])
    expect(s.staticX()).toBeUndefined()
    expect(s.keyframes()).toEqual([1, 2])
  })

  test('"Shared props" is read-only if all are animated', async () => {
    const s = await setup()
    const {tools, xOfBoth} = sharedPropsOf(s, false)
    expect(tools().clipNote).toEqual({
      mode: 'replace',
      label: LITE_READ_ONLY_REASON,
    })
    expect(labels(tools().contextMenuItems)).toEqual([])
    tools().permanentlyChangeEach!((v) => v + 5)
    tools().permanentlySetValue(7)
    expect(xOfBoth()[0]).toBe(1)
    expect(s.current()).toEqual(s.saved)
  })

  test('the details pane makes the prop read-only and says why', async () => {
    const s = await setup()
    const animated = await editingToolsOf(s, 'x')
    expect(animated.clipNote).toEqual({
      mode: 'replace',
      label: LITE_READ_ONLY_REASON,
    })
    expect(labels(animated.contextMenuItems)).toEqual([])

    const still = await editingToolsOf(s, 'y')
    expect(still.clipNote).toBeUndefined()
    expect(labels(still.contextMenuItems)).toEqual(['Reset to default'])
    still.permanentlySetValue(8)
    expect(s.shown().y).toBe(8)
  })
})
