import type {SampleVersion} from '../../kit/browserVersions'
import saved from './state.json'

/** The versions a visitor finds saved already: the launch page three ways. */

type Props = Record<string, unknown>
type Changes = Record<string, Record<string, Props>>

const rgb = (hex: string, a = 1) => {
  const n = parseInt(hex.slice(1), 16)
  return {r: (n >> 16) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a}
}

/** `state.json` with some static values set, as Studio would save it. */
function sample(
  revision: string,
  changes: Changes,
  about: {label: string; note: string; hoursAgo: number},
): SampleVersion {
  const state = structuredClone(saved) as any
  let changed = 0
  for (const [sheetId, objects] of Object.entries(changes)) {
    const sheet = (state.sheetsById[sheetId] ??= {})
    const byObject = ((sheet.staticOverrides ??= {}).byObject ??= {})
    for (const [objectKey, props] of Object.entries(objects)) {
      byObject[objectKey] = {...byObject[objectKey], ...props}
      changed += Object.keys(props).length
    }
  }
  state.revisionHistory = [revision, ...state.revisionHistory]
  return {
    ...about,
    state,
    summary: {changed, sheets: Object.keys(changes)},
  }
}

export const samples: SampleVersion[] = [
  sample(
    'sample-ember',
    {
      Launch: {
        Headline: {text: 'Slow burn.', color: rgb('#ffd7a8')},
        Bottle: {tint: rgb('#f2541b'), rotation: -12, x: 372},
        'Page / Copy': {
          text: 'Blood orange, cedar smoke and warm resin. The winter edition is out on 9 March.',
          color: rgb('#ffe6d2', 0.82),
        },
        'Page / Button': {color: rgb('#ff8a3d'), ink: rgb('#2a0b02')},
        'Page / Badge': {
          text: 'Winter\nedition',
          shape: 'burst',
          color: rgb('#ffb347'),
          width: 124,
          height: 124,
        },
      },
      Light: {
        Backdrop: {
          top: rgb('#1c0705'),
          bottom: rgb('#5a1a08'),
          glow: rgb('#e2571c', 0.85),
          accent: rgb('#ffc14d'),
        },
      },
    },
    {
      label: 'Ember, winter edition',
      note: 'Warmer all round, with a seal for the badge.',
      hoursAgo: 3,
    },
  ),
  sample(
    'sample-paper',
    {
      Launch: {
        Headline: {text: 'Cut stems.', color: rgb('#10301f')},
        Bottle: {tint: rgb('#c4dc3c'), rotation: 0, x: 420, fill: 0.62},
        'Page / Copy': {color: rgb('#17301f', 0.85)},
        'Page / Button': {
          color: rgb('#10301f'),
          ink: rgb('#f3f0e4'),
          radius: 4,
        },
        'Page / Badge': {
          shape: 'square',
          color: rgb('#10301f'),
          ink: rgb('#f3f0e4'),
          rotation: 0,
          x: 884,
          y: 36,
        },
      },
      Light: {
        Backdrop: {
          top: rgb('#f6f3e8'),
          bottom: rgb('#d9ddc8'),
          glow: rgb('#ffffff', 0.9),
          accent: rgb('#c4dc3c', 0.6),
          vignette: 0.15,
          vignetteColor: rgb('#6b7355'),
        },
      },
    },
    {
      label: 'Daylight on paper',
      note: 'A light page for print partners. Square badge, bottle upright.',
      hoursAgo: 26,
    },
  ),
  sample(
    'sample-midnight',
    {
      Launch: {
        Headline: {
          text: 'After dark.',
          color: rgb('#cbc4ff'),
          y: 70,
          size: 188,
        },
        Bottle: {tint: rgb('#6a4cff'), rotation: -22, x: 560, scale: 1.08},
        'Page / Copy': {x: 70, y: 300, color: rgb('#dcd8ff', 0.8), width: 340},
        'Page / Button': {
          label: 'Reserve a bottle',
          color: rgb('#cbc4ff'),
          ink: rgb('#0b0824'),
        },
        'Page / Badge': {
          text: 'Night\nrelease',
          shape: 'hexagon',
          color: rgb('#8f7bff'),
          x: 880,
          y: 380,
        },
      },
      Light: {
        Backdrop: {
          top: rgb('#03030f'),
          bottom: rgb('#141048'),
          glow: rgb('#4a35d6', 0.8),
          accent: rgb('#ff4fa3'),
          glowX: 66,
        },
      },
    },
    {
      label: 'Midnight launch',
      note: 'Bottle to the right and copy under the headline.',
      hoursAgo: 50,
    },
  ),
]
