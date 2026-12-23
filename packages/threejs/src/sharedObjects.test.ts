/*
 * @jest-environment jsdom
 */
import {
  AmbientLight,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
} from 'three'
import {uniform} from 'three/tsl'
import {MeshStandardNodeMaterial} from 'three/webgpu'
import {getProject} from '@unseenco/backstage'
import type {ISheet, ISheetObject} from '@unseenco/backstage'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import globals from '@unseenco/backstage-shared/globals'
import {
  autoAddCamera,
  autoAddMaterial,
  autoAddObject,
  autoAddObjects,
  autoAddRenderer,
  autoAddUniforms,
  detachAutoAdded,
} from './index'
import {
  getSheetObjectForObject3D,
  getSheetObjectsForObject3D,
} from './objectRegistry'
import {getSheetObjectsInScene} from './sceneWriters'

type State = Record<string, Record<string, unknown>>

let n = 0
const tick = () => getCoreTicker().tick()

/** Two sheets, with these static values per sheet and object. */
async function setup(state: State = {}) {
  const project = getProject(`Shared three ${n++}`, {
    state: {
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      revisionHistory: [],
      sheetsById: Object.fromEntries(
        Object.entries(state).map(([id, byObject]) => [
          id,
          {staticOverrides: {byObject}},
        ]),
      ),
    },
  })
  tick()
  await project.ready
  const [sceneA, sceneB] = [new Scene(), new Scene()]
  return {
    project,
    sheetA: project.sheet('A'),
    sheetB: project.sheet('B'),
    sceneA,
    sceneB,
  }
}

const add = (
  scene: Scene,
  name: string,
  material = new MeshStandardMaterial(),
) => {
  const mesh = new Mesh(new BoxGeometry(), material)
  mesh.name = name
  scene.add(mesh)
  return mesh
}

/** What three does before it draws a scene. */
const render = (scene: Scene) => {
  tick()
  scene.onBeforeRender(
    ...([] as unknown as Parameters<Scene['onBeforeRender']>),
  )
}

const paint = () => {
  const material = new MeshStandardMaterial({roughness: 0.5})
  material.name = 'Paint'
  return material
}

const find = (sheet: ISheet, key: string): ISheetObject =>
  sheet.getObjects().find((o) => o.address.objectKey === key)!
const keys = (sheet: ISheet) =>
  sheet.getObjects().map((o) => o.address.objectKey)
const roughness = (sheet: ISheet, key = 'Shared Materials / Paint') =>
  (find(sheet, key).value as {material: {roughness: number}}).material.roughness

const PAINT = 'Shared Materials / Paint'

describe('the `shared` option', () => {
  it('shares under the own key, another key, and leaves `local` props out', async () => {
    const t = await setup({
      $shared: {
        Car: {
          transform: {position: {x: 4}, scale: {x: 3}},
          material: {roughness: 0.1},
        },
      },
    })
    const a = add(t.sceneA, 'Car')
    const b = add(t.sceneB, 'Other')
    autoAddObject(a, t.sheetA, {shared: true})
    const inB = autoAddObject(b, t.sheetB, {
      shared: {key: 'Car', local: ['position', 'material.roughness']},
    })
    tick()
    expect([a.position.x, a.scale.x, a.material.roughness]).toEqual([4, 3, 0.1])
    expect([b.position.x, b.scale.x, b.material.roughness]).toEqual([0, 3, 1])
    expect(inB.address.objectKey).toBe('Other')
  })

  it('takes a whole category as `local`', async () => {
    const t = await setup({
      $shared: {Car: {rendering: {renderOrder: 5}, material: {roughness: 0.1}}},
    })
    const mesh = add(t.sceneA, 'Car')
    autoAddObject(mesh, t.sheetA, {shared: {local: ['material']}})
    tick()
    expect([mesh.renderOrder, mesh.material.roughness]).toEqual([5, 1])
  })

  it('works for cameras, uniforms, renderers and a whole model', async () => {
    const t = await setup({
      $shared: {
        Cam: {zoom: 2},
        Uniforms: {uGlow: 3},
        Renderer: {toneMappingExposure: 4},
        Wheel: {transform: {position: {x: 5}}},
      },
    })
    const camera = new PerspectiveCamera()
    const uniforms = {uGlow: {value: 0}}
    const renderer = {toneMapping: 0, toneMappingExposure: 1}
    autoAddCamera(camera, t.sheetA, {objectKey: 'Cam', shared: true})
    autoAddUniforms(uniforms, t.sheetA, {shared: true})
    autoAddRenderer(renderer, t.sheetA, {shared: true})
    const wheel = add(t.sceneA, 'Wheel')
    autoAddObjects(t.sceneA, t.sheetA, {shared: true})
    tick()
    expect([
      camera.zoom,
      uniforms.uGlow.value,
      renderer.toneMappingExposure,
      wheel.position.x,
    ]).toEqual([2, 3, 4, 5])
  })

  it('stops sharing when the object is added again without it', async () => {
    const t = await setup({$shared: {Car: {transform: {position: {x: 4}}}}})
    autoAddObject(add(t.sceneA, 'Car'), t.sheetA, {shared: true})
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const again = add(t.sceneA, 'Car')
    autoAddObject(again, t.sheetA)
    warn.mockRestore()
    tick()
    expect(again.position.x).toBe(0)
  })

  it('covers a material that several meshes of the sheet use', async () => {
    const t = await setup({$shared: {[PAINT]: {material: {roughness: 0.1}}}})
    const material = paint()
    autoAddObject(add(t.sceneA, 'Plain', material), t.sheetA)
    autoAddObject(add(t.sceneA, 'Car', material), t.sheetA, {shared: 'My car'})
    tick()
    expect(material.roughness).toBe(0.1)
  })
})

describe('one material on two sheets', () => {
  it('gets an object on each, with shared values', async () => {
    const t = await setup({$shared: {[PAINT]: {material: {roughness: 0.1}}}})
    const material = paint()
    const a = autoAddObject(add(t.sceneA, 'Body', material), t.sheetA)
    expect(a.value).toHaveProperty('material')
    const b = autoAddObject(add(t.sceneB, 'Body', material), t.sheetB)

    expect(keys(t.sheetA)).toEqual(['Body', PAINT])
    expect(keys(t.sheetB)).toEqual(expect.arrayContaining(['Body', PAINT]))
    expect(a.getShowPropsOf()).toEqual([find(t.sheetA, PAINT)])
    expect(b.getShowPropsOf()).toEqual([find(t.sheetB, PAINT)])
    tick()
    expect([roughness(t.sheetA), roughness(t.sheetB)]).toEqual([0.1, 0.1])
    expect(material.roughness).toBe(0.1)
  })

  it('shows the override of the scene being rendered', async () => {
    const t = await setup({
      $shared: {[PAINT]: {material: {roughness: 0.1, metalness: 0.3}}},
      B: {[PAINT]: {material: {roughness: 0.9}}},
    })
    const material = paint()
    autoAddObject(add(t.sceneA, 'Body', material), t.sheetA)
    autoAddObject(add(t.sceneB, 'Body', material), t.sheetB)

    for (let i = 0; i < 2; i++) {
      render(t.sceneA)
      expect([material.roughness, material.metalness]).toEqual([0.1, 0.3])
      render(t.sceneB)
      expect([material.roughness, material.metalness]).toEqual([0.9, 0.3])
    }
  })

  it('leaves values alone that the app changes itself', async () => {
    const t = await setup({B: {[PAINT]: {material: {roughness: 0.9}}}})
    const material = paint()
    autoAddObject(add(t.sceneA, 'Body', material), t.sheetA)
    autoAddObject(add(t.sceneB, 'Body', material), t.sheetB)
    render(t.sceneA)
    material.metalness = 0.77
    render(t.sceneB)
    render(t.sceneA)
    expect(material.metalness).toBe(0.77)
  })

  it.each([
    ['after', true],
    ['before', false],
  ])('works with autoAddMaterial() %s the meshes', async (_, meshesFirst) => {
    const t = await setup({$shared: {[PAINT]: {material: {roughness: 0.1}}}})
    const material = paint()
    const addMeshes = () => {
      autoAddObject(add(t.sceneA, 'Body', material), t.sheetA)
      autoAddObject(add(t.sceneB, 'Body', material), t.sheetB)
    }
    if (meshesFirst) addMeshes()
    const inA = autoAddMaterial(material, t.sheetA, {objectKey: 'My paint'})
    if (!meshesFirst) addMeshes()
    tick()
    expect(roughness(t.sheetA, inA.address.objectKey)).toBe(0.1)
    expect(roughness(t.sheetB)).toBe(0.1)
    expect(autoAddMaterial(material, t.sheetB)).toBe(find(t.sheetB, PAINT))
  })

  it("uses the key given by one sheet, and `shared: false` doesn't share", async () => {
    const t = await setup({
      $shared: {
        Lacquer: {material: {roughness: 0.2}},
        [PAINT]: {material: {roughness: 0.1}},
      },
    })
    const material = paint()
    autoAddObject(add(t.sceneB, 'Body', material), t.sheetB)
    autoAddMaterial(material, t.sheetA, {objectKey: 'P', shared: 'Lacquer'})
    tick()
    expect(roughness(t.sheetB)).toBe(0.2)

    const other = paint()
    autoAddMaterial(other, t.sheetA, {objectKey: 'Own', shared: false})
    autoAddMaterial(other, t.sheetB, {objectKey: 'Own'})
    tick()
    expect(roughness(t.sheetB, 'Own')).toBe(0.5)
  })

  it('starts from the original values, not those of the first sheet', async () => {
    const t = await setup({A: {[PAINT]: {material: {roughness: 0.9}}}})
    const material = paint()
    autoAddMaterial(material, t.sheetA, {objectKey: PAINT})
    tick()
    expect(material.roughness).toBe(0.9)
    autoAddObject(add(t.sceneB, 'Body', material), t.sheetB)
    expect(roughness(t.sheetB)).toBe(0.5)
  })

  it('shows named uniforms on both', async () => {
    const t = await setup()
    const material = new MeshStandardNodeMaterial()
    material.name = 'Paint'
    material.colorNode = uniform(1).setName('uGlow') as never
    autoAddObject(add(t.sceneA, 'Body', material as never), t.sheetA)
    autoAddObject(add(t.sceneB, 'Body', material as never), t.sheetB)
    for (const sheet of [t.sheetA, t.sheetB]) {
      expect(find(sheet, PAINT).value).toHaveProperty('material.uniforms.uGlow')
    }
  })

  it('works for two instances of one sheet, without sharing', async () => {
    const t = await setup({
      A: {[PAINT]: {material: {roughness: 0.9}}},
      $shared: {[PAINT]: {material: {roughness: 0.1}}},
    })
    const second = t.project.sheet('A', 'second')
    const material = paint()
    autoAddObject(add(t.sceneA, 'Body', material), t.sheetA)
    autoAddObject(add(t.sceneB, 'Body', material), second)
    tick()
    expect([roughness(t.sheetA), roughness(second)]).toEqual([0.9, 0.9])
  })

  it('goes back to one writer when a sheet lets go', async () => {
    const t = await setup({B: {[PAINT]: {material: {roughness: 0.9}}}})
    const material = paint()
    const [a, b] = [
      add(t.sceneA, 'Body', material),
      add(t.sceneB, 'Body', material),
    ]
    autoAddObject(a, t.sheetA)
    autoAddObject(b, t.sheetB)
    render(t.sceneA)
    detachAutoAdded(a)
    expect(keys(t.sheetA)).toEqual([])
    expect(material.roughness).toBe(0.9)
  })
})

describe('one object on two sheets', () => {
  const setupCar = async (state: State = {}) => {
    const t = await setup(state)
    autoAddObject(add(t.sceneA, 'Floor'), t.sheetA)
    autoAddObject(add(t.sceneB, 'Floor'), t.sheetB)
    return t
  }

  it('has the values of the scene it is in', async () => {
    const t = await setupCar({
      $shared: {Car: {transform: {scale: {x: 2}}}},
      A: {Car: {transform: {position: {x: 1}}}},
      B: {Car: {transform: {position: {x: 9}}}},
    })
    const car = add(t.sceneA, 'Car')
    const a = autoAddObject(car, t.sheetA, {shared: true})
    const b = autoAddObject(car, t.sheetB, {shared: true})
    render(t.sceneA)
    expect([car.position.x, car.scale.x]).toEqual([1, 2])
    expect(car.matrixWorld.elements[12]).toBe(1)
    expect(getSheetObjectForObject3D(car)).toBe(a)

    t.sceneB.add(car)
    render(t.sceneB)
    expect([car.position.x, car.scale.x]).toEqual([9, 2])
    expect(getSheetObjectForObject3D(car)).toBe(b)
    expect(getSheetObjectsInScene(car, t.sceneB)).toEqual([b])
  })

  it('works for a camera outside the scenes', async () => {
    const t = await setupCar({
      A: {Camera: {transform: {position: {x: 1}}}},
      B: {Camera: {transform: {position: {x: 9}}}},
    })
    const camera = new PerspectiveCamera()
    autoAddCamera(camera, t.sheetA)
    autoAddCamera(camera, t.sheetB)
    render(t.sceneA)
    expect(camera.position.x).toBe(1)
    render(t.sceneB)
    expect(camera.position.x).toBe(9)
    expect(camera.matrixWorldInverse.elements[12]).toBe(-9)
  })

  it('knows the other sheet by elimination when it has nothing else there', async () => {
    const t = await setup({
      A: {Car: {transform: {position: {x: 1}}}},
      B: {Car: {transform: {position: {x: 9}}}},
    })
    autoAddObject(add(t.sceneA, 'Floor'), t.sheetA)
    const car = add(t.sceneB, 'Car')
    autoAddObject(car, t.sheetB)
    autoAddObject(car, t.sheetA)
    render(t.sceneB)
    expect(car.position.x).toBe(9)
  })

  it('lets two sheets of one scene both write, as before', async () => {
    const t = await setup({A: {Light: {transform: {position: {x: 1}}}}})
    const light = new AmbientLight()
    light.name = 'Light'
    t.sceneA.add(light)
    autoAddObject(add(t.sceneA, 'Floor'), t.sheetA)
    autoAddObject(add(t.sceneA, 'Wall'), t.sheetB)
    const inA = autoAddObject(light, t.sheetA)
    const inB = autoAddObject(light, t.sheetB)
    render(t.sceneA)
    expect(getSheetObjectsInScene(light, t.sceneA)).toEqual([inA, inB])
  })

  it('autoAddObjects() adds a model to a second sheet only with `shared`', async () => {
    const t = await setupCar()
    const model = new Group()
    const wheel = new Mesh()
    wheel.name = 'Wheel'
    model.add(wheel)
    model.name = 'Model'
    const inA = autoAddObjects(model, t.sheetA)
    expect(autoAddObjects(model, t.sheetB).objects).toEqual(inA.objects)
    const inB = autoAddObjects(model, t.sheetB, {shared: true})
    expect(inB.objects.get(wheel)!.sheet).toBe(t.sheetB)
    expect(getSheetObjectsForObject3D(wheel)).toHaveLength(2)

    inB.detach()
    expect(getSheetObjectForObject3D(wheel)).toBe(inA.objects.get(wheel))
    detachAutoAdded(model)
    expect(getSheetObjectForObject3D(wheel)).toBeUndefined()
  })
})
