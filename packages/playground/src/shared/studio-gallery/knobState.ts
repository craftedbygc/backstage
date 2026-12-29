import {STUDIO_THEME_RULES} from '@unseenco/backstage-shared/devServerProtocol'
import type {
  StudioTheme,
  StudioThemeColors,
} from '@unseenco/backstage-shared/devServerProtocol'
import {studioThemeKnobs} from '@unseenco/backstage/studio/styles/theme'
import {
  deriveStudioTokens,
  studioLightTokenDefaults,
  studioTokenDefaults,
} from '@unseenco/backstage/studio/styles/tokens'
import type {
  StudioColorScheme,
  StudioTokenKnobs,
  StudioTokens,
} from '@unseenco/backstage/studio/styles/tokens'

const storageKey = 'studio-gallery'

export type ThemeColor = keyof StudioThemeColors
/** What a theme sets for both colour modes. */
export type ThemeShape = Exclude<
  keyof StudioTheme,
  ThemeColor | StudioColorScheme
>

export type GalleryState = {
  scheme: StudioColorScheme
  /** The theme being made. Its colours are kept per colour mode. */
  theme: StudioTheme
  /** Changes to the knobs a theme can't reach, for working on Studio itself. */
  knobs: Partial<StudioTokenKnobs>
}

const emptyState = (scheme: StudioColorScheme): GalleryState => ({
  scheme,
  theme: {},
  knobs: {},
})

export function loadState(): GalleryState {
  const system = matchMedia('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark'
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (saved) return {...emptyState(system), ...saved}
  } catch {
    // unreadable storage: start again
  }
  return emptyState(system)
}

export function saveState(state: GalleryState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    // storage full or blocked: it just doesn't persist
  }
}

const defaultsOf = (scheme: StudioColorScheme) =>
  scheme === 'light' ? studioLightTokenDefaults : studioTokenDefaults

export function knobsOf({
  scheme,
  theme,
  knobs,
}: GalleryState): StudioTokenKnobs {
  return {
    ...defaultsOf(scheme),
    ...studioThemeKnobs(theme, scheme),
    ...knobs,
  }
}

/** Derived `--studio-*` variables that differ from the scheme's own. */
export function changedTokens(state: GalleryState): StudioTokens {
  const defaults = deriveStudioTokens({scheme: state.scheme})
  return Object.fromEntries(
    Object.entries(deriveStudioTokens(knobsOf(state))).filter(
      ([name, value]) => defaults[name as keyof StudioTokens] !== value,
    ),
  )
}

/** The theme to copy: a colour that is the same in both modes is set once. */
export function themeToExport({dark, light, ...both}: StudioTheme) {
  const out: StudioTheme = {...both}
  const modes = {dark: {...dark}, light: {...light}}
  for (const color of STUDIO_THEME_RULES.colors) {
    const value = modes.dark[color]
    if (value === undefined || value !== modes.light[color]) continue
    out[color] = value
    delete modes.dark[color]
    delete modes.light[color]
  }
  // Both or neither: with one, Studio would only have that mode.
  if (Object.keys({...modes.dark, ...modes.light}).length > 0) {
    Object.assign(out, modes)
  }
  return out
}
