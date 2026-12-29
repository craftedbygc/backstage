/*
 * @jest-environment jsdom
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from './types'
import {
  getAllPossibleAssetIDs,
  isDirectAssetUrl,
  stripImageAssetsFromAhistoricStaticOverrides,
} from './assets'

describe('isDirectAssetUrl', () => {
  it('returns true for absolute and path-like urls', () => {
    expect(isDirectAssetUrl('https://example.com/a.png')).toBe(true)
    expect(isDirectAssetUrl('http://localhost:8080/textures/noise.jpg')).toBe(
      true,
    )
    expect(isDirectAssetUrl('blob:https://example.com/uuid')).toBe(true)
    expect(isDirectAssetUrl('data:image/png;base64,abc')).toBe(true)
    expect(isDirectAssetUrl('./textures/noise.jpg')).toBe(true)
    expect(isDirectAssetUrl('/assets/texture.png')).toBe(true)
  })

  it('returns false for Backstage-managed filenames', () => {
    expect(isDirectAssetUrl('texture.png')).toBe(false)
    expect(isDirectAssetUrl('My image.png')).toBe(false)
  })
})

describe('stripImageAssetsFromAhistoricStaticOverrides', () => {
  it('removes image asset values from ahistoric static overrides', () => {
    const byObject = {
      Hero: {
        material: {
          map: {type: 'image', id: 'texture.png'},
          color: {r: 1, g: 0, b: 0, a: 1},
        },
      },
    }

    stripImageAssetsFromAhistoricStaticOverrides(byObject)

    expect(byObject).toEqual({
      Hero: {
        material: {
          color: {r: 1, g: 0, b: 0, a: 1},
        },
      },
    })
  })
})

describe('getAllPossibleAssetIDs', () => {
  const file = (id: string) => ({type: 'file', id})
  const image = (id: string) => ({type: 'image', id})
  const sequence = (value: unknown) => ({
    tracksByObject: {
      Hero: {
        trackData: {a: {type: 'BasicKeyframedTrack', keyframes: [{value}]}},
      },
    },
  })

  it('finds images and files in static values and in every sequence', async () => {
    const {project} = await setupTestProject({
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      revisionHistory: [],
      sheetsById: {
        Scene: {
          staticOverrides: {
            byObject: {
              Hero: {map: image('a.png'), deep: {model: file('b.glb')}},
              Empty: {model: file(''), list: [file('c.hdr')]},
            },
          },
          sequencesById: {
            default: sequence(image('d.png')),
            mobile: sequence(file('e.glb')),
          },
        },
      },
    } as $IntentionalAny)

    expect(getAllPossibleAssetIDs(project).sort()).toEqual([
      'a.png',
      'b.glb',
      'c.hdr',
      'd.png',
      'e.glb',
    ])
    expect(getAllPossibleAssetIDs(project, 'image').sort()).toEqual([
      'a.png',
      'd.png',
    ])
  })
})
