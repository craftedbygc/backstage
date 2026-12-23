import {buildGizmoTools, buildViewTools} from './toolbarTools'

const gizmo = (over = {}) => ({
  mode: 'translate' as const,
  space: 'world' as const,
  snapEnabled: false,
  shortcuts: true,
  onMode: jest.fn(),
  onSpace: jest.fn(),
  onToggleSnap: jest.fn(),
  ...over,
})

describe('buildGizmoTools', () => {
  it('lists mode, space and snap with the keys in the tooltips', () => {
    const tools = buildGizmoTools(gizmo())
    expect(tools.map((t) => t.type)).toEqual(['Switch', 'Switch', 'Icon'])
    const mode = tools[0] as Extract<(typeof tools)[number], {type: 'Switch'}>
    expect(mode.options.map((o) => o.label)).toEqual([
      'Translate (W)',
      'Rotate (E)',
      'Scale (R)',
    ])
  })

  it('leaves the keys out when shortcuts are off', () => {
    const tools = buildGizmoTools(gizmo({shortcuts: false}))
    const mode = tools[0] as Extract<(typeof tools)[number], {type: 'Switch'}>
    expect(mode.options.map((o) => o.label)).toEqual([
      'Translate',
      'Rotate',
      'Scale',
    ])
  })

  it('wires snap as a toggle button', () => {
    const state = gizmo({snapEnabled: true})
    const snap = buildGizmoTools(state)[2] as {
      selected: boolean
      onClick: () => void
    }
    expect(snap.selected).toBe(true)
    snap.onClick()
    expect(state.onToggleSnap).toHaveBeenCalled()
  })

  it('reports mode and space changes', () => {
    const state = gizmo()
    const [mode, space] = buildGizmoTools(state) as Array<{
      onChange: (value: string) => void
    }>
    mode.onChange('rotate')
    space.onChange('local')
    expect(state.onMode).toHaveBeenCalledWith('rotate')
    expect(state.onSpace).toHaveBeenCalledWith('local')
  })
})

describe('buildViewTools', () => {
  const view = (over = {}) => ({
    shortcuts: true,
    hasInspectedObject: true,
    isolated: false,
    viewMode: 'shaded' as const,
    selectionBoxEnabled: true,
    lightHelpersEnabled: false,
    fogEnabled: false,
    onFrame: jest.fn(),
    onToggleFog: jest.fn(),
    onToggleIsolate: jest.fn(),
    onViewMode: jest.fn(),
    onToggleSelectionBox: jest.fn(),
    onToggleLightHelpers: jest.fn(),
    ...over,
  })

  it('mentions F on the frame button', () => {
    const [frame] = buildViewTools(view()) as Array<{title: string}>
    expect(frame.title).toBe('Frame selection (F)')
  })

  it('drops the key when shortcuts are off', () => {
    const [frame] = buildViewTools(view({shortcuts: false})) as Array<{
      title: string
    }>
    expect(frame.title).toBe('Frame selection')
  })
})
