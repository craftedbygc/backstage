import {
  deriveStudioRole,
  deriveStudioTokens,
  getStudioAccentHex,
  getStudioDesignTokens,
  setStudioAccentHex,
  setStudioColorScheme,
  setStudioMotionReduced,
  setStudioScale,
  studioAccentHex,
  studioLightTokenDefaults,
  studioReducedMotionTokens,
  studioTokensToCss,
} from './tokens'
import type {StudioColorScheme} from './tokens'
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

type Rgba = [number, number, number, number]

const parse = (value: string): Rgba => {
  if (value.startsWith('#')) {
    const n = parseInt(value.slice(1), 16)
    return [n >> 16, (n >> 8) & 255, n & 255, 1]
  }
  const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number)
  return [r, g, b, a]
}
const over = ([r, g, b, a]: Rgba, bg: Rgba): Rgba => [
  r * a + bg[0] * (1 - a),
  g * a + bg[1] * (1 - a),
  b * a + bg[2] * (1 - a),
  1,
]
const luminance = ([r, g, b]: Rgba) => {
  const [R, G, B] = [r, g, b].map((u) =>
    u / 255 <= 0.03928 ? u / 255 / 12.92 : ((u / 255 + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * R + 0.7152 * G + 0.0722 * B
}
const contrast = (a: Rgba, b: Rgba) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

describe.each<StudioColorScheme>(['dark', 'light'])('%s contrast', (scheme) => {
  const t = deriveStudioTokens({scheme})
  const colour = (name: string) => parse(t[`--studio-${name}`])
  /** Text on a surface, which may itself be translucent over the panel. */
  const ratio = (text: string, ...surfaces: string[]) => {
    const bg = surfaces.reduce(
      (under, name) => over(colour(name), under),
      colour('panel'),
    )
    return contrast(over(colour(text), bg), bg)
  }

  // `text-4` is for disabled controls and marks, which AA leaves out.
  test.each([
    ...['text', 'text-2', 'text-3'].flatMap((text) =>
      ['bg', 'panel', 'chip', 'field', 'pop'].map((surface) => [text, surface]),
    ),
    // `text-3` misses on these by a little on dark (4.49 and 4.32).
    ['text-2', 'chip-hover'],
    ['text-2', 'seg-on'],
    ['text-2', 'chip-press'],
    ['text-2', 'pop', 'menu-hl'],
    ['accent-text', 'accent-soft'],
    ['accent-text', 'chip', 'accent-soft'],
    ['danger', 'danger-soft'],
    ['danger', 'pop'],
    ['ok', 'ok-soft'],
    ['unsaved', 'unsaved-soft'],
    ['side-remote', 'panel'],
    ['side-local', 'panel'],
    ['side-published', 'panel'],
    ['act-ink', 'act'],
    ['accent-ink', 'accent'],
    ['playhead-ink', 'playhead'],
    ['tip-ink', 'tip'],
  ])('%s on %s %s is AA', (text, ...surfaces) => {
    expect(ratio(text, ...surfaces)).toBeGreaterThanOrEqual(4.5)
  })

  // Marks that carry meaning need 3:1.
  test.each([
    'kf',
    'kf-sel',
    'unsaved',
    ...['a', 'b', 'c', 'd', 'e', 'f'].map((c) => `curve-${c}`),
  ])('%s shows on the panel', (mark) => {
    expect(ratio(mark, 'panel')).toBeGreaterThanOrEqual(3)
  })
})

describe('light', () => {
  test('has every token dark has', () => {
    expect(Object.keys(deriveStudioTokens({scheme: 'light'})).sort()).toEqual(
      Object.keys(deriveStudioTokens()).sort(),
    )
  })

  test('starts from its own knobs, which can be overridden', () => {
    const t = deriveStudioTokens({scheme: 'light', panelBg: '#fafafa'})
    expect(t['--studio-panel']).toBe('#fafafa')
    expect(t['--studio-bg']).toBe(studioLightTokenDefaults.trayBg)
    expect(t['--studio-text']).toBe('rgba(23,23,26,0.94)')
  })

  test('a pale accent is darkened where it would vanish, not on buttons', () => {
    const pale = '#f5d36b'
    const t = deriveStudioTokens({
      scheme: 'light',
      action: pale,
      selection: pale,
      keyframe: pale,
    })
    const panel = parse(t['--studio-panel'])
    for (const name of ['kf', 'accent', 'accent-text'] as const) {
      expect(
        contrast(parse(t[`--studio-${name}`]), panel),
      ).toBeGreaterThanOrEqual(4.5)
    }
    expect(t['--studio-act']).toBe(pale)
    expect(
      contrast(parse(t['--studio-act-ink']), parse(pale)),
    ).toBeGreaterThanOrEqual(4.5)
  })
})

describe('user settings in the token sheet', () => {
  const sheet = () => getStudioStyles('studio-tokens')!

  afterEach(() => {
    setStudioScale(1)
    setStudioMotionReduced(false)
    setStudioColorScheme('system')
  })

  test('the colour mode follows the system until one is picked', () => {
    const query = '@media (prefers-color-scheme: light)'
    expect(sheet()).toContain('--studio-panel:#161618')
    expect(sheet()).toContain(query)

    setStudioColorScheme('light')
    expect(sheet()).not.toContain(query)
    expect(sheet().lastIndexOf('--studio-panel:#ffffff')).toBeGreaterThan(
      sheet().lastIndexOf('--studio-panel:#161618'),
    )

    setStudioColorScheme('dark')
    expect(sheet()).not.toContain(query)
    expect(sheet()).not.toContain('--studio-panel:#ffffff')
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
