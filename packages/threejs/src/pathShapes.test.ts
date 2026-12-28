import {OrthographicCamera, PerspectiveCamera, Vector3} from 'three'
import type {Camera} from 'three'
import {flatMaterial, screenViewOf, WideLine} from './pathShapes'

const HEIGHT = 200

/** The width of each place of the line on the screen, in px. */
function widthsOf(camera: Camera, points: Vector3[], width: number): number[] {
  camera.updateMatrixWorld()
  const line = new WideLine(points, width, flatMaterial(0))
  line.update(screenViewOf(camera, HEIGHT))
  const positions = line.mesh.geometry.getAttribute('position')
  const toScreen = (i: number) =>
    new Vector3().fromBufferAttribute(positions, i).project(camera)
  return points.map((_, i) => {
    const [a, b] = [toScreen(i * 2), toScreen(i * 2 + 1)]
    return Math.hypot(a.x - b.x, a.y - b.y) * (HEIGHT / 2)
  })
}

describe('WideLine', () => {
  // Away from the camera, so perspective would make the end thinner
  const points = [new Vector3(-2, 1, -5), new Vector3(3, -1, -40)]

  it('is as wide at any distance', () => {
    for (const width of widthsOf(new PerspectiveCamera(60, 1), points, 5)) {
      expect(width).toBeCloseTo(5, 0)
    }
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 100)
    for (const width of widthsOf(camera, points, 5)) {
      expect(width).toBeCloseTo(5)
    }
  })

  it('has no broken places where it goes straight to the camera', () => {
    const line = [-2, -5, -9].map((z) => new Vector3(0, 0, z))
    for (const width of widthsOf(new PerspectiveCamera(60, 1), line, 5)) {
      expect(width).not.toBeNaN()
    }
  })
})
