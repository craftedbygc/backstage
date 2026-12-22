import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  SphereGeometry,
} from 'three'
import type {Texture, WebGLRenderer} from 'three'

type Panel = {
  position: [number, number, number]
  size: [number, number]
  /** Above 1 is brighter than white, for highlights that bloom. */
  power?: number
  color?: string
}

/**
 * An environment map made of studio softboxes, which is what gives metal and
 * glass their clean highlights. Drawn here, so there is no HDR file to load.
 */
export function createSoftboxEnvironment(
  renderer: WebGLRenderer,
  {room, panels}: {room: string; panels: Panel[]},
): Texture {
  const scene = new Scene()
  scene.add(
    new Mesh(
      new SphereGeometry(20, 32, 16),
      new MeshBasicMaterial({color: room, side: BackSide}),
    ),
  )
  for (const {position, size, power = 6, color = '#ffffff'} of panels) {
    const panel = new Mesh(
      new BoxGeometry(size[0], size[1], 0.1),
      new MeshBasicMaterial({color: new Color(color).multiplyScalar(power)}),
    )
    panel.position.set(...position)
    panel.lookAt(0, 0, 0)
    scene.add(panel)
  }
  const generator = new PMREMGenerator(renderer)
  const {texture} = generator.fromScene(scene, 0.02)
  generator.dispose()
  return texture
}
