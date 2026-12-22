import type {ISheet} from '@unseenco/backstage'
import type {MeshPhysicalMaterial} from 'three'
import {SRGBColorSpace as SRGB} from 'three'
import {colour, num} from '../../kit/props'
import {applyColor, applyMaterial, materialProps} from '../../kit/threeProps'
import {elements} from './lens'
import type {createLens} from './lens'

type Lens = ReturnType<typeof createLens>

const engravedText = 'OCELLI  35 mm  f/1.2      ASPHERICAL  ⌀ 58      NO. 00214'

const rgbaToHex = ({r, g, b}: {r: number; g: number; b: number}) =>
  `#${[r, g, b]
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

/**
 * What the lens is made of, one object per kind of part, and the few things
 * about it that can be counted or reshaped. Each default is what the lens was
 * built with, so adding an object never changes the picture.
 */
export function addLensObjects(sheet: ISheet, model: Lens) {
  const {materials} = model

  // Metal has no sheen, no glass and no refraction to speak of, so a metal
  // part has the rest of what a material can do.
  const metal = (material: MeshPhysicalMaterial) => {
    const {sheen, glass, refraction, ...rest} = materialProps(material)
    void [sheen, glass, refraction]
    return rest
  }
  type Metal = Omit<
    Parameters<typeof applyMaterial>[1],
    'sheen' | 'glass' | 'refraction'
  >
  const applyMetal = (material: MeshPhysicalMaterial, v: Metal) =>
    applyMaterial(material, {
      ...v,
      sheen: material.sheen,
      glass: material.transmission,
      refraction: material.ior,
    })

  // Every kind of metal and plastic on the lens, from its own material.
  for (const [name, material] of [
    ['Barrel', materials.barrel],
    ['Focus grip', materials.grip],
    ['Brass', materials.brass],
    ['Steel', materials.steel],
  ] as const) {
    sheet
      .object(`Lens / ${name}`, metal(material))
      .onValuesChange((v) => applyMetal(material, v))
  }

  // The dark inside and the red dot are about colour and not much else.
  const inside = materialProps(materials.inside)
  sheet
    .object('Lens / Interior', {
      color: inside.color,
      metalness: inside.metalness,
      roughness: inside.roughness,
    })
    .onValuesChange((v) => {
      applyColor(materials.inside.color, v.color)
      materials.inside.metalness = v.metalness
      materials.inside.roughness = v.roughness
    })
  const dotLook = materialProps(materials.dot)
  sheet
    .object('Lens / Index dot', {
      color: dotLook.color,
      glow: dotLook.glow,
      glowColor: dotLook.glowColor,
      size: num(1, 0, 8, 'size ×'),
    })
    .onValuesChange((v) => {
      applyColor(materials.dot.color, v.color)
      applyColor(materials.dot.emissive, v.glowColor)
      materials.dot.emissiveIntensity = v.glow
      model.setDotSize(v.size)
    })

  // Rebuilt only when a value changed: they make new geometry.
  let ribs = '72/0.045'
  const grip = sheet.object('Lens / Grip ribs', {
    ribs: num(72, 8, 160),
    depth: num(0.045, 0, 0.09),
  })
  grip.onValuesChange((v) => {
    const key = `${Math.round(v.ribs)}/${v.depth}`
    if (key === ribs) return
    ribs = key
    model.setRibs(Math.round(v.ribs), v.depth)
  })

  let blades = 11
  const iris = sheet.object('Lens / Aperture blades', {
    blades: num(11, 4, 24),
    ...metal(materials.blade),
  })
  iris.onValuesChange(({blades: count, ...v}) => {
    applyMetal(materials.blade, v)
    if (Math.round(count) === blades) return
    blades = Math.round(count)
    model.setBlades(blades)
  })

  let engraving = ''
  const engrave = sheet.object('Lens / Engraving', {
    text: engravedText,
    color: colour('#e9e7e2'),
    size: num(1, 0.4, 1.8, 'size ×'),
  })
  engrave.onValuesChange((v) => {
    const key = `${v.text}|${v.color}|${v.size}`
    if (key === engraving) return
    engraving = key
    model.setEngraving(v.text, rgbaToHex(v.color), v.size)
  })

  let scales = ''
  const scale = sheet.object('Lens / Scales', {
    color: colour('#e9e7e2'),
    accent: colour('#e0a24a', 1, 'nearest distance'),
    ticks: colour('#8b8b8f'),
    size: num(1, 0.4, 1.6, 'size ×'),
  })
  scale.onValuesChange((v) => {
    const key = `${v.color}|${v.accent}|${v.ticks}|${v.size}`
    if (key === scales) return
    scales = key
    model.setScales({
      color: rgbaToHex(v.color),
      accent: rgbaToHex(v.accent),
      tickColor: rgbaToHex(v.ticks),
      size: v.size,
    })
  })

  // Once apart, glass and housing travel separately: a bigger number is a
  // longer way. They only show once `Lens.explode` is above 0.
  const spread = sheet.object('Lens / Exploded view', {
    glassSpread: num(1, 0, 2.5),
    housingSpread: num(1, 0, 2.5),
  })
  const shape = sheet.object('Lens / Shape', {
    width: num(1, 0.4, 2),
    length: num(1, 0.4, 2.5),
  })

  // Each piece of glass: its coating, its edge and its curve.
  for (const [i, {name, coat}] of elements.entries()) {
    const {ground, surface, reshape} = model.glass[i]
    let shaped = '1/1'
    const object = sheet.object(`Glass / ${name}`, {
      coatA: colour(coat[0], 1, 'coating, head on'),
      coatB: colour(coat[1], 1, 'coating, at an angle'),
      edgeGlow: materialProps(ground).glowColor,
      curve: num(1, -1, 2.5),
      size: num(1, 0.4, 1.1, 'size ×'),
    })
    object.onValuesChange((v) => {
      surface.uniforms.uCoatA.value.setRGB(
        v.coatA.r,
        v.coatA.g,
        v.coatA.b,
        SRGB,
      )
      surface.uniforms.uCoatB.value.setRGB(
        v.coatB.r,
        v.coatB.g,
        v.coatB.b,
        SRGB,
      )
      ground.emissive.setRGB(v.edgeGlow.r, v.edgeGlow.g, v.edgeGlow.b, SRGB)
      const key = `${v.curve}/${v.size}`
      if (key === shaped) return
      shaped = key
      reshape(v.curve, v.size)
    })
  }
  return {spread, shape}
}
