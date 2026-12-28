/*
 * @jest-environment jsdom
 */
// Sequence editor edits made while a non-default variant is shown go to that
// variant and leave `default` alone.
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {ObjectAddressKey} from '@unseenco/backstage-shared/utils/ids'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {SheetState_Historic} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {Atom, val} from '@unseenco/backstage/dataverse'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {act, createElement} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'

// The gestures, menus and inputs are captured instead of being driven through
// the DOM, which would need layout and Studio's UI root.
const mockDrags: Record<string, $IntentionalAny> = {}
let mockMenuItems: () => Array<{label: string; callback: () => void}>
let mockLengthInput: {permanentlySetValue: (v: number) => void}

jest.mock('@unseenco/backstage/studio/uiComponents/useDrag', () => ({
  __esModule: true,
  default: (_node: unknown, opts: $IntentionalAny) => {
    mockDrags[opts.debugName] = opts
    return [false]
  },
}))
jest.mock(
  '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu',
  () => ({
    __esModule: true,
    default: (_node: unknown, opts: $IntentionalAny) => {
      mockMenuItems = opts.menuItems
      return [null]
    },
  }),
)
jest.mock(
  '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput',
  () => ({
    __esModule: true,
    default: (props: $IntentionalAny) => {
      mockLengthInput = props
      // The popover focuses it.
      return require('react').createElement('input', {ref: props.inputRef})
    },
  }),
)
jest.mock(
  '@unseenco/backstage/studio/uiComponents/Popover/PopoverForm',
  () => ({
    __esModule: true,
    default: (props: $IntentionalAny) => props.children('id'),
  }),
)
jest.mock('@unseenco/backstage/studio/uiComponents/Popover/usePopover', () => ({
  __esModule: true,
  default: () => ({node: null, toggle() {}, close() {}}),
}))
jest.mock('@unseenco/backstage/studio/uiComponents/usePresence', () => ({
  __esModule: true,
  default: () => ({attrs: {}, flag: undefined}),
  PresenceFlag: {},
}))
jest.mock(
  '@unseenco/backstage/studio/uiComponents/PointerEventsHandler',
  () => ({
    useCssCursorLock() {},
  }),
)
jest.mock(
  '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameStampPositionProvider',
  () => ({
    useLockFrameStampPosition() {},
    includeLockFrameStampAttrs: () => ({}),
  }),
)
jest.mock(
  '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/BasicKeyframedTrack/KeyframeEditor/useSingleKeyframeInlineEditorPopover',
  () => ({
    useKeyframeInlineEditorPopover: () => ({node: null, toggle() {}}),
    resolveKeyframePopoverTarget: () => null,
  }),
)

// Required, not imported: imports would run before the mocks are registered.
const CurveHandle =
  require('@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/BasicKeyframedTrack/KeyframeEditor/CurveHandle').default
const Curve =
  require('@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/BasicKeyframedTrack/KeyframeEditor/Curve').default
const GraphEditorDotScalar =
  require('@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/BasicKeyframedTrack/KeyframeEditor/GraphEditorDotScalar').default
const LengthEditorPopover =
  require('@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/LengthIndicator/LengthEditorPopover').default
const LengthIndicator =
  require('@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/LengthIndicator/LengthIndicator').default

// Studio Lite has no sequences.
const describeFull =
  process.env.BACKSTAGE_LITE_TEST === '1' ? describe.skip : describe

const key = 'obj' as ObjectAddressKey
const pathToProp = ['position', 'x']
const encoded = encodePathToProp(pathToProp)

/** Overriding an object copies its tracks, so both variants have the same ids. */
const sequence = (length: number) => ({
  type: 'PositionalSequence' as const,
  subUnitsPerUnit: 30,
  length,
  tracksByObject: {
    [key]: {
      trackIdByPropPath: {[encoded]: 'track'},
      trackData: {
        track: {
          type: 'BasicKeyframedTrack',
          keyframes: [0, 2].map((position) => ({
            id: `kf${position}`,
            position,
            value: position * 10,
            connectedRight: true,
            handles: [0.5, 1, 0.5, 0],
            type: 'bezier',
          })),
        },
      },
    },
  },
})

/** A sheet shown as `mobile`, whose sequence is shorter than `default`'s. */
async function setup() {
  const s = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequencesById: {default: sequence(10), mobile: sequence(5)},
    variantObjectOverrides: {mobile: [key]},
  } as $IntentionalAny as SheetState_Historic)
  s.sheet.publicApi.declareSequenceVariants(['default', 'mobile'])
  setStudioActiveSequenceVariant(s.sheet.address, 'mobile')
  s.ticker.tick()

  const saved = (variant: 'default' | 'mobile') =>
    val(
      s.studio.atomP.historic.coreByProject[s.project.address.projectId]
        .sheetsById[s.sheet.address.sheetId],
    )!.sequencesById![variant]!
  const keyframes = (variant: 'default' | 'mobile') =>
    (saved(variant).tracksByObject[key]!.trackData as $IntentionalAny).track
      .keyframes as Array<{position: number; handles: number[]}>

  const layoutP = new Atom<$IntentionalAny>({
    sheet: s.sheet,
    scaledSpace: {toUnitSpace: (px: number) => px / 100},
    graphEditorVerticalSpace: {toExtremumSpace: (px: number) => px / 100},
    clippedSpace: {fromUnitSpace: (x: number) => x * 100, width: 2000},
    rightDims: {height: 200},
  }).pointer

  const trackData = (
    saved('mobile').tracksByObject[key]!.trackData as $IntentionalAny
  ).track

  /** What the graph editor gives the first keyframe's components. */
  const keyframeProps = {
    index: 0,
    keyframe: trackData.keyframes[0],
    trackData,
    itemKey: 'item',
    layoutP,
    trackId: 'track',
    sheetObject: s.obj,
    pathToProp,
    extremumSpace: {
      fromValueSpace: (v: number) => v / 100,
      deltaToValueSpace: (v: number) => v * 100,
      lock: () => () => {},
    },
    isScalar: true,
    color: '1',
    propConfig: getPropConfigByPath(s.obj.template.staticConfig, pathToProp),
    isSelected: false,
    nextIsSelected: false,
  } as $IntentionalAny

  return {saved, keyframes, layoutP, keyframeProps}
}

/** Drags the gesture registered as `name` and lets go. */
function drag(name: string, dx: number, dy: number) {
  act(() => {
    const handlers = mockDrags[name].onDragStart(new MouseEvent('pointerdown'))
    handlers.onDrag(dx, dy)
    handlers.onDragEnd(true)
  })
}

describeFull('sequence editor edits on a non-default variant', () => {
  let root: Root

  beforeEach(() => {
    ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
    root = createRoot(
      document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    )
  })
  afterEach(() => act(() => root.unmount()))

  const render = (component: React.ElementType, props: object) =>
    act(() => root.render(createElement(component, props)))

  test('dragging a keyframe in the graph editor', async () => {
    const s = await setup()
    render(GraphEditorDotScalar, s.keyframeProps)

    drag('GraphEditorDotScalar/useDragKeyframe', 100, 0)

    expect(s.keyframes('mobile').map((k) => k.position)).toEqual([1, 2])
    expect(s.keyframes('default').map((k) => k.position)).toEqual([0, 2])
  })

  test('dragging a handle in the graph editor', async () => {
    const s = await setup()
    render(CurveHandle, {...s.keyframeProps, which: 'left'})

    drag('CurveHandler/useOurDrags', 50, 0)

    expect(s.keyframes('mobile')[0]!.handles[2]).toBe(0.75)
    expect(s.keyframes('default')[0]!.handles[2]).toBe(0.5)
  })

  test.each([
    ['a curve', Curve, 0],
    ['a handle', CurveHandle, 1],
    ['a keyframe', GraphEditorDotScalar, 1],
  ])('deleting from %s', async (_name, component, left) => {
    const s = await setup()
    render(component, {...s.keyframeProps, which: 'left'})

    act(() =>
      mockMenuItems()
        .find((i) => i.label === 'Delete')!
        .callback(),
    )

    expect(s.keyframes('mobile')).toHaveLength(left)
    expect(s.keyframes('default')).toHaveLength(2)
  })

  test('typing a sequence length', async () => {
    const s = await setup()
    render(LengthEditorPopover, {layoutP: s.layoutP, onRequestClose() {}})

    act(() => mockLengthInput.permanentlySetValue(7))

    expect(s.saved('mobile').length).toBe(7)
    expect(s.saved('default').length).toBe(10)
  })

  test('dragging the end of the sequence', async () => {
    const s = await setup()
    render(LengthIndicator, {layoutP: s.layoutP})

    drag('LengthIndicator/useDragBulge', 100, 0)

    expect(s.saved('mobile').length).toBe(6)
    expect(s.saved('default').length).toBe(10)
  })
})
