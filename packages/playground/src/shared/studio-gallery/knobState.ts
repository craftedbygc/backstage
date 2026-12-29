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

export const storageKey = 'studio-gallery-knobs'

const knobKeys = Object.keys(studioTokenDefaults) as Array<
  keyof StudioTokenKnobs
>
const hex6 = /^#[0-9a-f]{6}$/i

const systemScheme = (): StudioColorScheme =>
  matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'

/**
 * The knobs saved in localStorage over their scheme's defaults; bad entries are
 * ignored. The scheme is the system's until one is saved.
 */
export function loadKnobs(): StudioTokenKnobs {
  let knobs: Record<string, string | number> = getDefaultKnobs(systemScheme())
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (saved?.scheme === 'light' || saved?.scheme === 'dark') {
      knobs = getDefaultKnobs(saved.scheme)
    }
    const defaults = {...knobs}
    for (const key of knobKeys) {
      if (key === 'scheme') continue
      const value = saved?.[key]
      const def = defaults[key]
      if (typeof def === 'number') {
        if (typeof value === 'number' && Number.isFinite(value))
          knobs[key] = value
      } else if (typeof value === 'string') {
        const isColour = hex6.test(def)
        if (!isColour || hex6.test(value)) knobs[key] = value
      }
    }
  } catch {
    // unreadable storage: use the defaults
  }
  return knobs as StudioTokenKnobs
}

export function saveKnobs(knobs: StudioTokenKnobs) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(knobs))
  } catch {
    // storage full or blocked: the knobs just don't persist
  }
}

export function getDefaultKnobs(scheme: StudioColorScheme): StudioTokenKnobs {
  return {
    ...(scheme === 'light' ? studioLightTokenDefaults : studioTokenDefaults),
  }
}

/** Knobs that differ from their scheme's defaults, as `[name, value]`. */
export function diffKnobs(
  knobs: StudioTokenKnobs,
): Array<[keyof StudioTokenKnobs, string | number]> {
  const defaults = getDefaultKnobs(knobs.scheme)
  return knobKeys
    .filter((key) => String(knobs[key]).toLowerCase() !== String(defaults[key]))
    .map((key) => [key, knobs[key]])
}

/** Derived `--studio-*` variables that differ from the scheme's own. */
export function diffTokens(knobs: StudioTokenKnobs): StudioTokens {
  const tokens = deriveStudioTokens(knobs)
  const defaultTokens = deriveStudioTokens({scheme: knobs.scheme})
  const out: StudioTokens = {}
  for (const [name, value] of Object.entries(tokens)) {
    const key = name as `--studio-${string}`
    if (defaultTokens[key] !== value) out[key] = value
  }
  return out
}
