import {Group, Mesh, MeshStandardMaterial} from 'three'
import {moveMaterialState} from './index'

const track = (name: string) => ({
  type: 'BasicKeyframedTrack',
  __debugName: name,
  keyframes: [],
})

const state = () => ({
  sheetsById: {
    Scene: {
      staticOverrides: {
        byObject: {
          Hero: {material: {roughness: 0.2}, transform: {position: {x: 1}}},
          Lamp: {material: {roughness: 0.9}},
        },
      },
      staticOverridesByVariant: {
        mobile: {byObject: {Hero: {material: {metalness: 1}}}},
      },
      variantObjectOverrides: {mobile: ['Hero']},
      sequencesById: {
        default: {
          type: 'PositionalSequence',
          length: 5,
          tracksByObject: {
            Hero: {
              trackData: {
                t1: track('Hero:["material","opacity"]'),
                t2: track('Hero:["visible"]'),
              },
              trackIdByPropPath: {
                '["material","opacity"]': 't1',
                '["visible"]': 't2',
              },
            },
          },
        },
      },
    },
  },
  definitionVersion: '0.4.0',
})

const KEY = 'Shared Materials / Steel'

describe('moveMaterialState', () => {
  it('moves values, keyframes and variants to the material', () => {
    const before = state()
    const {Scene} = moveMaterialState(before, {Hero: 'Steel'}).sheetsById as any
    expect(before).toEqual(state())

    expect(Scene.staticOverrides.byObject).toEqual({
      Hero: {transform: {position: {x: 1}}},
      Lamp: {material: {roughness: 0.9}},
      [KEY]: {material: {roughness: 0.2}},
    })
    expect(Scene.staticOverridesByVariant.mobile.byObject).toEqual({
      [KEY]: {material: {metalness: 1}},
    })
    expect(Scene.variantObjectOverrides.mobile).toEqual(['Hero', KEY])

    const {tracksByObject} = Scene.sequencesById.default
    expect(tracksByObject.Hero.trackIdByPropPath).toEqual({
      '["visible"]': 't2',
    })
    expect(tracksByObject[KEY]).toEqual({
      trackData: {t1: track(`${KEY}:["material","opacity"]`)},
      trackIdByPropPath: {'["material","opacity"]': 't1'},
    })
  })

  it('reads the names from a scene, and changes nothing the second time', () => {
    const material = new MeshStandardMaterial()
    material.name = 'Steel'
    const mesh = new Mesh(undefined, material)
    mesh.name = 'Hero'
    const scene = new Group().add(mesh)
    const once = moveMaterialState(state(), scene)
    expect(once).toEqual(moveMaterialState(state(), {Hero: 'Steel'}))
    expect(moveMaterialState(once, scene)).toEqual(once)
  })
})
