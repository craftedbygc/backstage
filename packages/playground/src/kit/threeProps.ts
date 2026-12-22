import {types} from '@unseenco/backstage'
import type {Color, Light, MeshPhysicalMaterial, Object3D} from 'three'
import {SRGBColorSpace} from 'three'
import {num} from './props'

/**
 * The three.js half of `props.ts`. Each group reads its defaults from the thing
 * it will control, so adding one never changes the picture.
 */

type Rgba = {r: number; g: number; b: number; a: number}

const fromColor = (color: Color) => {
  const {r, g, b} = color.getRGB({r: 0, g: 0, b: 0}, SRGBColorSpace)
  return types.rgba({r, g, b, a: 1})
}
export const applyColor = (color: Color, {r, g, b}: Rgba) =>
  color.setRGB(r, g, b, SRGBColorSpace)

/** What an object is made of: enough to turn plastic into chrome or glass. */
export const materialProps = (material: MeshPhysicalMaterial) => ({
  color: fromColor(material.color),
  metalness: num(material.metalness, 0, 1),
  roughness: num(material.roughness, 0, 1),
  clearcoat: num(material.clearcoat, 0, 1),
  sheen: num(material.sheen, 0, 1),
  iridescence: num(material.iridescence, 0, 1),
  glass: num(material.transmission, 0, 1, 'glass (needs metalness 0)'),
  refraction: num(material.ior, 1, 2.33, 'refraction (ior)'),
  // Glow is off by default, but it has a colour, so turning it up shows.
  glowColor: material.emissive.getHex()
    ? fromColor(material.emissive)
    : types.rgba({r: 1, g: 1, b: 1, a: 1}),
  glow: num(material.emissive.getHex() ? material.emissiveIntensity : 0, 0, 10),
  opacity: num(material.opacity, 0, 1),
  wireframe: types.boolean(material.wireframe),
})

type MaterialValues = {
  color: Rgba
  metalness: number
  roughness: number
  clearcoat: number
  sheen: number
  iridescence: number
  glass: number
  refraction: number
  glowColor: Rgba
  glow: number
  opacity: number
  wireframe: boolean
}

export function applyMaterial(
  material: MeshPhysicalMaterial,
  v: MaterialValues,
) {
  applyColor(material.color, v.color)
  material.metalness = v.metalness
  material.roughness = v.roughness
  material.clearcoat = v.clearcoat
  material.sheen = v.sheen
  material.iridescence = v.iridescence
  material.transmission = v.glass
  // Without a thickness, glass is a flat pane and nothing bends behind it.
  if (v.glass > 0 && material.thickness === 0) material.thickness = 0.5
  material.ior = v.refraction
  applyColor(material.emissive, v.glowColor)
  material.emissiveIntensity = v.glow
  material.opacity = v.opacity
  material.wireframe = v.wireframe
  const transparent = v.opacity < 1
  if (transparent && !material.transparent) {
    material.transparent = true
    material.needsUpdate = true
  }
}

export const lightProps = (light: Light, maxPower = 10) => ({
  color: fromColor(light.color),
  power: num(light.intensity, 0, maxPower),
  x: num(light.position.x, -10, 10),
  y: num(light.position.y, -10, 10),
  z: num(light.position.z, -10, 10),
})

export function applyLight(
  light: Light,
  v: {color: Rgba; power: number; x: number; y: number; z: number},
) {
  applyColor(light.color, v.color)
  light.intensity = v.power
  light.position.set(v.x, v.y, v.z)
}

const degrees = 180 / Math.PI

/** Where an object is. `scale` multiplies the size it was built at. */
export const placementProps = (object: Object3D, reach = 5) => ({
  position: types.compound({
    x: num(object.position.x, -reach, reach),
    y: num(object.position.y, -reach, reach),
    z: num(object.position.z, -reach, reach),
  }),
  rotation: types.compound({
    x: num(object.rotation.x * degrees, -360, 360),
    y: num(object.rotation.y * degrees, -360, 360),
    z: num(object.rotation.z * degrees, -360, 360),
  }),
  scale: num(1, 0, 4),
  visible: types.boolean(object.visible),
})

type Vec = {x: number; y: number; z: number}

/** Call once, when the object has its designed scale. Returns the setter. */
export function bindPlacement(object: Object3D) {
  const built = object.scale.clone()
  return (v: {
    position: Vec
    rotation: Vec
    scale: number
    visible: boolean
  }) => {
    object.position.set(v.position.x, v.position.y, v.position.z)
    object.rotation.set(
      v.rotation.x / degrees,
      v.rotation.y / degrees,
      v.rotation.z / degrees,
    )
    object.scale.copy(built).multiplyScalar(v.scale)
    object.visible = v.visible
  }
}
