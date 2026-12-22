import {
  deriveStudioRole,
  deriveStudioTokens,
  getStudioAccentHex,
  getStudioDesignTokens,
  setStudioAccentHex,
  setStudioMotionReduced,
  setStudioScale,
  studioAccentHex,
  studioReducedMotionTokens,
  studioTokensToCss,
} from './tokens'
import {getStudioStyles} from './styleRegistry'

describe('studio design tokens', () => {
  test('defaults are C · Tray’s signed-off values', () => {
    const t = deriveStudioTokens()
    expect(t['--studio-accent']).toBe('#eaddcd')
    expect(t['--studio-accent-ink']).toBe('rgb(33,31,29)')
    expect(t['--studio-accent-text']).toBe('rgb(245,238,230)')
    expect(t['--studio-accent-soft']).toBe('rgba(234,221,205,0.13)')
    expect(t['--studio-panel']).toBe('#161618')
    expect(t['--studio-chip-hover']).toBe('rgb(38,38,41)')
    expect(t['--studio-text-2']).toBe('rgba(255,255,255,0.63)')
    expect(t['--studio-line-soft']).toBe('rgba(255,255,255,0.06)')
    expect(t['--studio-pane-r']).toBe('12px')
    expect(t['--studio-r-sm']).toBe('7px')
    expect(t['--studio-tree-row']).toBe('28px')
    expect(t['--studio-track-row']).toBe('26px')
    expect(t['--studio-side-remote']).toBe('#e8846f')
    expect(t['--studio-t-slow']).toBe('240ms')
  })

  test('exposes the panel channels so translucent icon ink can be flattened', () => {
    const t = deriveStudioTokens()
    expect([
      t['--studio-panel-r'],
      t['--studio-panel-g'],
      t['--studio-panel-b'],
    ]).toEqual(['22', '22', '24'])
  })

  test('a role gets dark ink when light and white ink when dark', () => {
    expect(deriveStudioRole('#eaddcd').ink).toBe('rgb(33,31,29)')
    expect(deriveStudioRole('#695b6e').ink).toBe('#ffffff')
    expect(deriveStudioRole('#abc').base).toBe('#aabbcc')
    expect(deriveStudioRole('#000000').text).toBe('rgb(128,128,128)')
  })

  test('knobs drive derived tokens', () => {
    const t = deriveStudioTokens({
      keyframe: '#4ab0b0',
      rowHeight: 28,
      controlRadius: 6,
      durationScale: 0.5,
      uiFont: 'System UI',
    })
    expect(t['--studio-kf']).toBe('#4ab0b0')
    expect(t['--studio-key-line']).toBe('rgba(74,176,176,0.55)')
    expect(t['--studio-tree-row']).toBe('24px')
    expect(t['--studio-r-xs']).toBe('3px')
    expect(t['--studio-t-fast']).toBe('70ms')
    expect(t['--studio-font']).toMatch(/^system-ui/)
  })

  test('bad knob values fall back to the defaults', () => {
    const t = deriveStudioTokens({
      selection: 'cream',
      rowHeight: Number.NaN,
    } as any)
    expect(t['--studio-accent']).toBe('#eaddcd')
    expect(t['--studio-row']).toBe('32px')
  })

  test('tokens serialise to declarations', () => {
    expect(studioTokensToCss({'--studio-a': '1px', '--studio-b': 'red'})).toBe(
      '--studio-a:1px;--studio-b:red;',
    )
  })
})

describe('accentHex and the design tokens', () => {
  afterEach(() => setStudioAccentHex(studioAccentHex))

  test('the default accent keeps C’s colour roles', () => {
    const t = getStudioDesignTokens()
    expect(t['--studio-act']).toBe('#eaddcd')
    expect(t['--studio-accent']).toBe('#eaddcd')
    expect(t['--studio-kf']).toBe('#eaddcd')
  })

  test('a custom accent drives action, selection and keyframe', () => {
    setStudioAccentHex('#c026d3')
    const t = getStudioDesignTokens()
    expect(t['--studio-act']).toBe('#c026d3')
    expect(t['--studio-accent']).toBe('#c026d3')
    expect(t['--studio-kf']).toBe('#c026d3')
    expect(t['--studio-unsaved']).toBe('#f5d36b')
  })

  test('setStudioAccentHex rejects non-hex values', () => {
    expect(() => setStudioAccentHex('magenta')).toThrow(/accentHex/)
    expect(() => setStudioAccentHex('#gg0000')).toThrow(/accentHex/)
    expect(getStudioAccentHex()).toBe(studioAccentHex)
  })

  test('reduced motion stops movement and caps durations at 100ms', () => {
    const r = studioReducedMotionTokens(deriveStudioTokens())
    expect(r['--studio-rise']).toBe('none')
    expect(r['--studio-t-fast']).toBe('100ms')
    expect(r['--studio-t-slow']).toBe('100ms')
    const fast = studioReducedMotionTokens(
      deriveStudioTokens({durationScale: 0.5}),
    )
    expect(fast['--studio-t-fast']).toBe('70ms')
  })
})

describe('user settings in the token sheet', () => {
  const sheet = () => getStudioStyles('studio-tokens')!

  afterEach(() => {
    setStudioScale(1)
    setStudioMotionReduced(false)
  })

  test('the UI scale zooms the host, and only when it isn’t 100%', () => {
    setStudioScale(1.25)
    expect(sheet()).toContain('--studio-scale:1.25;zoom:1.25')
    setStudioScale(1)
    expect(sheet()).not.toContain('zoom:')
  })

  test('reduced motion no longer waits for the system setting', () => {
    setStudioMotionReduced(true)
    expect(sheet()).not.toContain('prefers-reduced-motion')
    expect(sheet()).toContain('--studio-rise:none')
    setStudioMotionReduced(false)
    expect(sheet()).toContain('prefers-reduced-motion')
  })
})
