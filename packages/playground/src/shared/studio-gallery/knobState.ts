import {
  deriveStudioTokens,
  studioTokenDefaults,
} from '@unseenco/backstage/studio/styles/tokens'
import type {
  StudioTokenKnobs,
  StudioTokens,
} from '@unseenco/backstage/studio/styles/tokens'

export const storageKey = 'studio-gallery-knobs'

const defaults: StudioTokenKnobs = {...studioTokenDefaults}
const knobKeys = Object.keys(defaults) as Array<keyof StudioTokenKnobs>
const hex6 = /^#[0-9a-f]{6}$/i

/** The knobs saved in localStorage over C's defaults; bad entries are ignored. */
export function loadKnobs(): StudioTokenKnobs {
  const knobs: Record<string, string | number> = {...defaults}
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    for (const key of knobKeys) {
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

export function getDefaultKnobs(): StudioTokenKnobs {
  return {...defaults}
}

/** Knobs that differ from C, as `[name, value]`. */
export function diffKnobs(
  knobs: StudioTokenKnobs,
): Array<[keyof StudioTokenKnobs, string | number]> {
  return knobKeys
    .filter((key) => String(knobs[key]).toLowerCase() !== String(defaults[key]))
    .map((key) => [key, knobs[key]])
}

const defaultTokens = deriveStudioTokens()

/** Derived `--studio-*` variables that differ from C's. */
export function diffTokens(knobs: StudioTokenKnobs): StudioTokens {
  const tokens = deriveStudioTokens(knobs)
  const out: StudioTokens = {}
  for (const [name, value] of Object.entries(tokens)) {
    const key = name as `--studio-${string}`
    if (defaultTokens[key] !== value) out[key] = value
  }
  return out
}
