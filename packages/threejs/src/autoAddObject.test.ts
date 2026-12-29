/*
 * @jest-environment jsdom
 */
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  LightProbe,
  Mesh,
  MeshPhongMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PointLight,
  RectAreaLight,
  Scene,
  SpotLight,
} from 'three'
import type {ISheetObject} from '@unseenco/backstage'
import type {Material} from 'three'
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {
  autoAddCamera,
  autoAddMaterial,
  autoAddObject,
  configureBackstageThreejs,
} from './index'
import {getMaterialEntry} from './materialRegistry'

async function setup() {
  const {sheet, ticker} = await setupTestSheet({
    staticOverrides: {byObject: {}},
    sequence: {
      type: 'PositionalSequence',
      subUnitsPerUnit: 30,
      length: 10,
      tracksByObject: {},
    },
  })
  return {sheet: sheet.publicApi, ticker}
}

function mesh(name: string, material: Material = new MeshPhongMaterial()) {
  const m = new Mesh(new BoxGeometry(1, 1, 1), material)
  m.name = name
  return m
}

const typeLabel = (obj: ISheetObject) => privateAPI(obj).template.getTypeLabel()

const keys = (obj: ISheetObject) => Object.keys(obj.value as object)

describe('autoAddObject registration', () => {
  test('returns the existing object for the same object and key (bug 16)', async () => {
    const {sheet} = await setup()
    const box = mesh('Box')
    const first = autoAddObject(box, sheet)
    const second = autoAddObject(box, sheet)
    expect(second).toBe(first)
    // Its own material is not treated as shared.
    expect(first.value).toHaveProperty('material')
    expect(getMaterialEntry(box.material, sheet)?.mode).toBe('embedded')
    expect(
      sheet.getObjects().filter((o) => o.address.objectKey !== 'obj'),
    ).toHaveLength(1)
  })

  test('warns once when a key is linked to a different object', async () => {
    const {sheet} = await setup()
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const first = autoAddObject(mesh('Same'), sheet)
    for (let i = 0; i < 2; i++) {
      expect(autoAddObject(mesh('Same'), sheet)).toBe(first)
    }
    const calls = warn.mock.calls.filter((c) => String(c[0]).includes('"Same"'))
    expect(calls).toHaveLength(1)
    expect(String(calls[0][0])).toContain('objectKey')
    warn.mockRestore()
  })

  test('a rebuilt object takes over its key (hot reload without detaching)', async () => {
    const {sheet, ticker} = await setup()
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const obj = autoAddObject(mesh('Box'), sheet)
    const rebuilt = mesh('Box', new MeshStandardMaterial())
    expect(autoAddObject(rebuilt, sheet)).toBe(obj)
    ticker.tick()
    obj.initialValue = {transform: {position: {x: 5, y: 0, z: 0}}}
    ticker.tick()
    expect(rebuilt.position.x).toBe(5)
    expect(obj.value).toHaveProperty('material.roughness')
    warn.mockRestore()
  })

  test('does not take over an object the app created itself', async () => {
    const {sheet} = await setup()
    sheet.object('Box', {x: 0})
    expect(() => autoAddObject(mesh('Box'), sheet)).toThrow('twice')
  })

  test('applies transforms to objects with matrixAutoUpdate off (bug 17)', async () => {
    const {sheet, ticker} = await setup()
    const box = mesh('Static')
    box.matrixAutoUpdate = false
    const obj = autoAddObject(box, sheet)
    ticker.tick()
    obj.initialValue = {transform: {position: {x: 4, y: 0, z: 0}}}
    ticker.tick()
    expect(box.position.x).toBe(4)
    expect(box.matrix.elements[12]).toBe(4)
    expect(box.matrixWorldNeedsUpdate).toBe(true)
  })

  test('passes the three type as typeLabel', async () => {
    const {sheet} = await setup()
    const instanced = new InstancedMesh(
      new BoxGeometry(),
      new MeshStandardMaterial(),
      3,
    )
    instanced.name = 'Crowd'
    expect(typeLabel(autoAddObject(instanced, sheet))).toBe('InstancedMesh')
    const group = new Group()
    group.name = 'Rig'
    expect(typeLabel(autoAddObject(group, sheet))).toBe('Group')
  })

  test('gives the material type to a shared material object', async () => {
    const {sheet} = await setup()
    const material = new MeshStandardMaterial()
    material.name = 'Paint'
    autoAddObject(mesh('A', material), sheet)
    autoAddObject(mesh('B', material), sheet)
    const shared = sheet
      .getObjects()
      .find((o) => o.address.objectKey === 'Shared Materials / Paint')!
    expect(typeLabel(shared)).toBe('MeshStandardMaterial')
  })
})

describe('shared material split options (bugs 14, 15)', () => {
  test('uses the first registration options and merges extra uniforms', async () => {
    const {sheet} = await setup()
    const material = new MeshStandardMaterial()
    material.name = 'Opts'
    autoAddObject(mesh('A', material), sheet, {
      exclude: {material: ['roughness']},
      uniforms: {uA: {value: 1}},
    })
    autoAddObject(mesh('B', material), sheet, {
      uniforms: {uB: {value: 2}},
    })
    const shared = sheet
      .getObjects()
      .find((o) => o.address.objectKey === 'Shared Materials / Opts')!
    const value = shared.value as {material: Record<string, unknown>}
    expect(value.material).not.toHaveProperty('roughness')
    expect(value.material).toHaveProperty('metalness')
    expect(Object.keys(value.material.uniforms as object).sort()).toEqual([
      'uA',
      'uB',
    ])
  })

  test('keeps the first mesh transient and static paths when splitting', async () => {
    const {sheet} = await setup()
    const material = new MeshStandardMaterial()
    material.name = 'Paths'
    const hostObj = autoAddObject(mesh('A', material), sheet, {
      static: {transform: ['position']},
    })
    autoAddObject(mesh('B', material), sheet, {
      static: {transform: ['scale']},
    })
    const template = privateAPI(hostObj).template
    expect(template.isStaticPropPath(['transform', 'position', 'x'])).toBe(true)
    expect(template.isStaticPropPath(['transform', 'scale', 'x'])).toBe(false)
    expect(typeLabel(hostObj)).toBe('Mesh')
  })

  test('explicit autoAddMaterial on an embedded material splits it', async () => {
    const {sheet} = await setup()
    const material = new MeshStandardMaterial()
    material.name = 'Late'
    const host = autoAddObject(mesh('Host', material), sheet)
    expect(host.value).toHaveProperty('material')

    const materialObj = autoAddMaterial(material, sheet, {
      objectKey: 'My Late Material',
    })
    expect(host.value).not.toHaveProperty('material')
    expect(host.getShowPropsOf()).toContain(materialObj)
    expect(materialObj.address.objectKey).toBe('My Late Material')

    const entry = getMaterialEntry(material, sheet)!
    expect(entry.mode).toBe('shared')
    expect(entry.autoCreated).toBe(false)
    expect(entry.users?.has(host)).toBe(true)
  })

  test('only one object writes to the material after the split', async () => {
    const {sheet, ticker} = await setup()
    const material = new MeshStandardMaterial()
    material.name = 'One Writer'
    const host = autoAddObject(mesh('Host', material), sheet)
    const materialObj = autoAddMaterial(material, sheet)
    ticker.tick()

    materialObj.initialValue = {material: {roughness: 0.2}}
    ticker.tick()
    expect(material.roughness).toBeCloseTo(0.2)
    host.initialValue = {transform: {position: {x: 1, y: 0, z: 0}}}
    ticker.tick()
    expect(material.roughness).toBeCloseTo(0.2)
  })
})

describe('autoAddObject by object type', () => {
  test('meshes get a rendering compound', async () => {
    const {sheet, ticker} = await setup()
    const box = mesh('Box')
    const obj = autoAddObject(box, sheet)
    expect(keys(obj)).toEqual(
      expect.arrayContaining(['visible', 'transform', 'rendering', 'material']),
    )
    ticker.tick()
    obj.initialValue = {
      rendering: {castShadow: true, receiveShadow: true, renderOrder: 3.4},
    }
    ticker.tick()
    expect(box.castShadow).toBe(true)
    expect(box.receiveShadow).toBe(true)
    expect(box.renderOrder).toBe(3)
  })

  test('exclude and include cover the rendering category', async () => {
    const {sheet} = await setup()
    const a = autoAddObject(mesh('A'), sheet, {
      exclude: {rendering: ['renderOrder']},
    })
    expect(Object.keys((a.value as any).rendering)).toEqual([
      'castShadow',
      'receiveShadow',
    ])
    const b = autoAddObject(mesh('B'), sheet, {
      include: {rendering: ['castShadow']},
    })
    expect(Object.keys((b.value as any).rendering)).toEqual(['castShadow'])
    // A flat include list still filters only material props and uniforms.
    const c = autoAddObject(mesh('C'), sheet, {include: ['shininess']})
    expect(Object.keys((c.value as any).rendering)).toHaveLength(3)
    expect(Object.keys((c.value as any).material)).toEqual(['shininess'])
  })

  test('a flat exclude list reaches the new categories', async () => {
    const {sheet} = await setup()
    const obj = autoAddObject(mesh('Flat'), sheet, {exclude: ['renderOrder']})
    expect(Object.keys((obj.value as any).rendering)).not.toContain(
      'renderOrder',
    )
  })

  test('point lights get light props and no rotation or scale', async () => {
    const {sheet, ticker} = await setup()
    const light = new PointLight('#ff8800', 2, 10, 1.5)
    light.name = 'Bulb'
    const obj = autoAddObject(light, sheet)
    const value = obj.value as any
    expect(Object.keys(value.transform)).toEqual(['position'])
    expect(Object.keys(value.light).sort()).toEqual(
      ['castShadow', 'color', 'decay', 'distance', 'intensity'].sort(),
    )
    expect(value).not.toHaveProperty('rendering')
    ticker.tick()
    obj.initialValue = {light: {intensity: 5, distance: 3, decay: 2}}
    ticker.tick()
    expect(light.intensity).toBe(5)
    expect(light.distance).toBe(3)
    expect(light.decay).toBe(2)
  })

  test('ambient lights only keep visible and light props', async () => {
    const {sheet} = await setup()
    const ambient = new AmbientLight()
    ambient.name = 'Ambient'
    const value = autoAddObject(ambient, sheet).value as any
    expect(value).not.toHaveProperty('transform')
    expect(Object.keys(value.light).sort()).toEqual(['color', 'intensity'])
    expect(value).toHaveProperty('visible')

    const probe = new LightProbe()
    probe.name = 'Probe'
    const probeValue = autoAddObject(probe, sheet).value as any
    expect(Object.keys(probeValue.light)).toEqual(['intensity'])
    expect(probeValue).not.toHaveProperty('transform')
  })

  test('hemisphere, directional and spot lights', async () => {
    const {sheet, ticker} = await setup()
    const hemi = new HemisphereLight('#ffffff', '#222222', 0.5)
    hemi.name = 'Hemi'
    const hemiValue = autoAddObject(hemi, sheet).value as any
    expect(Object.keys(hemiValue.light)).toEqual(
      expect.arrayContaining(['color', 'groundColor', 'intensity']),
    )

    const sun = new DirectionalLight()
    sun.name = 'Sun'
    sun.castShadow = true
    const sunObj = autoAddObject(sun, sheet)
    const sunValue = sunObj.value as any
    expect(Object.keys(sunValue.transform)).toEqual(['position'])
    expect(sunValue.light).toHaveProperty('target')
    expect(Object.keys(sunValue.light.shadow).sort()).toEqual(
      expect.arrayContaining(['bias', 'normalBias', 'radius']),
    )
    ticker.tick()
    sunObj.initialValue = {
      light: {target: {x: 1, y: 2, z: 3}, shadow: {bias: -0.001}},
    }
    ticker.tick()
    expect(sun.target.position.toArray()).toEqual([1, 2, 3])
    expect(sun.shadow.bias).toBeCloseTo(-0.001)

    const spot = new SpotLight()
    spot.name = 'Spot'
    const spotValue = autoAddObject(spot, sheet).value as any
    expect(Object.keys(spotValue.light)).toEqual(
      expect.arrayContaining(['angle', 'penumbra', 'decay', 'distance']),
    )
    expect(spotValue.light).not.toHaveProperty('shadow')
    expect(spotValue.light).toHaveProperty('castShadow')
  })

  test('a light target in the scene graph is not given a target prop', async () => {
    const {sheet} = await setup()
    const scene = new Scene()
    const sun = new DirectionalLight()
    sun.name = 'Sun'
    scene.add(sun, sun.target)
    const value = autoAddObject(sun, sheet).value as any
    expect(value.light).not.toHaveProperty('target')
  })

  test('rect area lights keep rotation and get width and height', async () => {
    const {sheet} = await setup()
    const area = new RectAreaLight('#ffffff', 3, 4, 5)
    area.name = 'Panel'
    const value = autoAddObject(area, sheet).value as any
    expect(Object.keys(value.transform).sort()).toEqual([
      'position',
      'rotation',
      'scale',
    ])
    expect(value.light).toHaveProperty('width')
    expect(value.light).toHaveProperty('height')
    expect(value).not.toHaveProperty('rendering')
  })

  test('scenes get a scene compound and only visible otherwise', async () => {
    const {sheet, ticker} = await setup()
    const scene = new Scene()
    scene.name = 'World'
    scene.background = new Color('#112233')
    scene.fog = new Fog('#aabbcc', 1, 50)
    scene.backgroundBlurriness = 0.2
    const obj = autoAddObject(scene, sheet)
    const value = obj.value as any
    expect(value).toHaveProperty('visible')
    expect(value).not.toHaveProperty('transform')
    expect(Object.keys(value.scene).sort()).toEqual(
      [
        'background',
        'backgroundBlurriness',
        'backgroundIntensity',
        'backgroundRotation',
        'environment',
        'environmentIntensity',
        'environmentRotation',
        'fog',
      ].sort(),
    )
    expect(Object.keys(value.scene.fog).sort()).toEqual([
      'color',
      'far',
      'near',
    ])

    ticker.tick()
    obj.initialValue = {
      scene: {
        backgroundBlurriness: 0.7,
        environmentIntensity: 2,
        backgroundRotation: {x: 0, y: 1, z: 0},
        fog: {near: 5, far: 80},
      },
    }
    ticker.tick()
    expect(scene.backgroundBlurriness).toBeCloseTo(0.7)
    expect(scene.environmentIntensity).toBe(2)
    expect(scene.backgroundRotation.y).toBe(1)
    expect((scene.fog as Fog).near).toBe(5)
    expect((scene.fog as Fog).far).toBe(80)
  })

  test('exp2 fog shows density; no fog or texture background is skipped', async () => {
    const {sheet} = await setup()
    const scene = new Scene()
    scene.name = 'Misty'
    scene.fog = new FogExp2('#ffffff', 0.02)
    const value = autoAddObject(scene, sheet).value as any
    expect(Object.keys(value.scene.fog).sort()).toEqual(['color', 'density'])
    expect(value.scene).not.toHaveProperty('background')

    const plain = new Scene()
    plain.name = 'Plain'
    const plainValue = autoAddObject(plain, sheet).value as any
    expect(plainValue.scene).not.toHaveProperty('fog')
  })

  test('cameras delegate to autoAddCamera and are not given a hitbox', async () => {
    const {sheet} = await setup()
    const camera = new PerspectiveCamera()
    camera.name = 'Cam'
    const obj = autoAddObject(camera, sheet, {
      transient: ['near'],
      static: ['focalLength'],
    })
    expect(obj.value).toHaveProperty('focalLength')
    expect(camera.children).toHaveLength(0)
    expect(typeLabel(obj)).toBe('PerspectiveCamera')
    const template = privateAPI(obj).template
    expect(template.isTransientPropPath(['near'])).toBe(true)
    expect(template.isStaticPropPath(['focalLength'])).toBe(true)
  })
})

describe('autoAddCamera', () => {
  test('supports transient, static and exclude, and is idempotent', async () => {
    const {sheet} = await setup()
    const camera = new OrthographicCamera()
    camera.name = 'Ortho'
    const obj = autoAddCamera(camera, sheet, {
      transient: ['transform.position'],
      static: ['zoom'],
      exclude: ['far'],
    })
    expect(autoAddCamera(camera, sheet)).toBe(obj)
    expect(obj.value).not.toHaveProperty('far')
    expect(obj.value).not.toHaveProperty('focalLength')
    const template = privateAPI(obj).template
    expect(template.isTransientPropPath(['transform', 'position', 'x'])).toBe(
      true,
    )
    expect(template.isStaticPropPath(['zoom'])).toBe(true)
    expect(typeLabel(obj)).toBe('OrthographicCamera')
    expect(camera.children).toHaveLength(0)
  })

  test('does not add anything to the camera (bug 7)', async () => {
    const {sheet} = await setup()
    const scene = new Scene()
    const camera = new PerspectiveCamera()
    camera.name = 'Plain'
    autoAddCamera(camera, sheet, {scene})
    expect(camera.children).toHaveLength(0)
    expect(scene.children).toEqual([camera])
  })
})

describe('configureBackstageThreejs for new categories', () => {
  test('defaults apply to light excludes', async () => {
    const {sheet} = await setup()
    const {reset} = configureBackstageThreejs({
      autoAddObject: {exclude: {light: ['shadow', 'castShadow']}},
    })
    const light = new SpotLight()
    light.name = 'Cfg'
    light.castShadow = true
    const value = autoAddObject(light, sheet).value as any
    expect(value.light).not.toHaveProperty('shadow')
    expect(value.light).not.toHaveProperty('castShadow')
    reset()
  })
})
