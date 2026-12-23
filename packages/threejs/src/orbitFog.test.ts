import {Fog, FogExp2, PerspectiveCamera, Scene} from 'three'
import {createOrbitFog} from './orbitFog'

const orbit = new PerspectiveCamera()
const other = new PerspectiveCamera()

function render(scene: Scene, camera: PerspectiveCamera, during: () => void) {
  const args = [null, scene, camera, null] as never as Parameters<
    Scene['onBeforeRender']
  >
  scene.onBeforeRender(...args)
  during()
  ;(scene.onAfterRender as (...a: unknown[]) => void)(...args)
}

describe('createOrbitFog', () => {
  it('hides linear and exp2 fog only for the orbit view, then restores it', () => {
    for (const fog of [new Fog(0xffffff, 2, 9), new FogExp2(0xffffff, 0.3)]) {
      const scene = new Scene()
      scene.fog = fog
      const before = fog.toJSON()
      const orbitFog = createOrbitFog({
        scenes: [scene],
        isHidden: (camera) => camera === orbit,
      })

      render(scene, orbit, () => {
        expect(scene.fog).toBe(fog)
        if (fog instanceof Fog) expect(fog.near).toBeGreaterThan(1e20)
        else expect(fog.density).toBe(0)
        render(scene, orbit, () => {})
        expect(fog.toJSON()).not.toEqual(before)
      })
      expect(fog.toJSON()).toEqual(before)
      render(scene, other, () => expect(fog.toJSON()).toEqual(before))
      orbitFog.dispose()
    }
  })

  it('restores after a render that threw, and unhooks on dispose', () => {
    const scene = new Scene()
    const fog = new Fog(0xffffff, 2, 9)
    scene.fog = fog
    const calls: string[] = []
    const own = () => calls.push('own')
    scene.onBeforeRender = own
    const orbitFog = createOrbitFog({scenes: [scene], isHidden: () => true})

    ;(scene.onBeforeRender as (...a: unknown[]) => void)(null, scene, orbit)
    expect(calls).toEqual(['own'])
    orbitFog.restore()
    expect(fog.near).toBe(2)

    orbitFog.dispose()
    expect(scene.onBeforeRender).toBe(own)
    expect(Object.keys(scene)).not.toContain('onAfterRender')
  })
})
