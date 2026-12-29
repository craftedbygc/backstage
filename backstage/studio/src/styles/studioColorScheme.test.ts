/*
 * @jest-environment jsdom
 */
import {
  getStudioColorScheme,
  onStudioColorSchemeChange,
} from './studioColorScheme'
import {setStudioColorScheme} from './tokens'

describe('the colour scheme in effect', () => {
  let light = false
  const listeners = new Set<() => void>()
  const setSystem = (next: 'light' | 'dark') => {
    light = next === 'light'
    listeners.forEach((listener) => listener())
  }

  beforeEach(() => {
    window.matchMedia = ((media: string) => ({
      media,
      get matches() {
        return light
      },
      addEventListener: (_: string, l: () => void) => listeners.add(l),
      removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    })) as unknown as typeof window.matchMedia
  })

  afterEach(() => {
    setStudioColorScheme('system')
    setSystem('dark')
  })

  test('follows the system live, until one is picked', () => {
    const seen: string[] = []
    const stop = onStudioColorSchemeChange(() =>
      seen.push(getStudioColorScheme()),
    )
    expect(getStudioColorScheme()).toBe('dark')
    setSystem('light')
    setStudioColorScheme('dark')
    setSystem('dark')
    setStudioColorScheme('light')
    expect(seen).toEqual(['light', 'dark', 'dark', 'light'])
    stop()
    expect(listeners.size).toBe(0)
  })
})
