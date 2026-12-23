import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Points,
  PointsMaterial,
  ShaderMaterial,
  Texture,
  AdditiveBlending,
} from 'three'
import {markDevtoolsObject} from './debugObjects'
import {
  MAX_TREE_ROWS,
  buildSceneTree,
  collectExpandedToDepth,
  computeSceneSignature,
  describeGeometry,
  describeMaterial,
  describeObject,
  readRendererStats,
} from './sceneInspectorData'
import type {ObjectRow} from './sceneInspectorData'

const objectRows = (rows: ReturnType<typeof buildSceneTree>) =>
  rows.filter((row): row is ObjectRow => row.kind === 'object')
const names = (rows: ReturnType<typeof buildSceneTree>) =>
  objectRows(rows).map((row) => row.name)

describe('describeGeometry', () => {
  it('reads an indexed geometry', () => {
    const info = describeGeometry(new BoxGeometry(1, 2, 3))
    expect(info.type).toBe('BoxGeometry')
    expect(info.indexed).toBe(true)
    expect(info.vertices).toBe(24)
    expect(info.triangles).toBe(12)
    expect(info.groups).toBe(6)
    expect(info.attributes.map((a) => a.name)).toEqual([
      'position',
      'normal',
      'uv',
    ])
    expect(info.attributes[0]).toEqual({
      name: 'position',
      itemSize: 3,
      count: 24,
      arrayType: 'Float32Array',
    })
    expect(info.boundingBoxSize).toEqual([1, 2, 3])
  })

  it('counts triangles from positions when not indexed, and morph targets', () => {
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(18), 3),
    )
    geometry.morphAttributes.position = [
      new BufferAttribute(new Float32Array(18), 3),
    ]
    const info = describeGeometry(geometry)
    expect(info.indexed).toBe(false)
    expect(info.vertices).toBe(6)
    expect(info.triangles).toBe(2)
    expect(info.morphAttributes).toEqual(['position'])
  })

  it('does not write a boundingBox onto the geometry', () => {
    const geometry = new BoxGeometry()
    describeGeometry(geometry)
    expect(geometry.boundingBox).toBeNull()
  })

  it('skips the bounds of huge geometries without a cached box', () => {
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(3 * 250_000), 3),
    )
    expect(describeGeometry(geometry).boundingBoxSize).toBeNull()
    geometry.computeBoundingBox()
    expect(describeGeometry(geometry).boundingBoxSize).toEqual([0, 0, 0])
  })
})

describe('describeMaterial', () => {
  it('lists flags and own textures', () => {
    const map = new DataTexture(new Uint8Array(4 * 4 * 4), 4, 4)
    map.name = 'albedo'
    const material = new MeshStandardMaterial({
      map,
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
      alphaTest: 0.5,
      blending: AdditiveBlending,
      wireframe: true,
    })
    material.name = 'skin'
    const info = describeMaterial(material)
    expect(info.type).toBe('MeshStandardMaterial')
    expect(info.name).toBe('skin')
    expect(info.flags).toEqual([
      'transparent',
      'double sided',
      'depthWrite off',
      'wireframe',
      'alphaTest 0.5',
      'blending additive',
    ])
    expect(info.textures).toEqual([
      {slot: 'map', width: 4, height: 4, colorSpace: '', name: 'albedo'},
    ])
  })

  it('has no flags for a default material', () => {
    expect(describeMaterial(new MeshBasicMaterial()).flags).toEqual([])
  })

  it('finds ShaderMaterial uniform textures and counts uniforms', () => {
    const texture = new Texture()
    const material = new ShaderMaterial({
      uniforms: {uTime: {value: 0}, uMap: {value: texture}},
    })
    const info = describeMaterial(material)
    expect(info.uniformCount).toBe(2)
    expect(info.textures.map((t) => t.slot)).toEqual(['uniforms.uMap'])
  })

  it('lists node slots that are set', () => {
    const material = new MeshBasicMaterial() as unknown as Record<
      string,
      unknown
    >
    material.colorNode = {isNode: true}
    material.positionNode = null
    expect(
      describeMaterial(material as unknown as MeshBasicMaterial).nodeSlots,
    ).toEqual(['colorNode'])
  })
})

describe('describeObject', () => {
  it('describes a mesh', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    mesh.name = 'box'
    mesh.position.set(1, 2, 3)
    mesh.updateMatrixWorld(true)
    mesh.layers.enable(3)
    mesh.renderOrder = 5
    const info = describeObject(mesh)
    expect(info).toMatchObject({
      typeLabel: 'Mesh',
      name: 'box',
      worldPosition: [1, 2, 3],
      visible: true,
      layers: [0, 3],
      renderOrder: 5,
      instanceCount: null,
      childCount: 0,
      descendantCount: 0,
      subtreeTriangles: 12,
    })
  })

  it('multiplies instanced triangles and sums the subtree, skipping helpers', () => {
    const group = new Group()
    const instanced = new InstancedMesh(
      new BoxGeometry(),
      new MeshBasicMaterial(),
      10,
    )
    const plain = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    const helper = markDevtoolsObject(
      new Mesh(new BoxGeometry(), new MeshBasicMaterial()),
    )
    group.add(instanced, plain, helper)
    const info = describeObject(group)
    expect(info.childCount).toBe(3)
    expect(info.descendantCount).toBe(2)
    expect(info.subtreeTriangles).toBe(12 * 10 + 12)
    expect(describeObject(instanced).instanceCount).toBe(10)
    expect(describeObject(instanced).typeLabel).toBe('InstancedMesh')
  })
})

describe('readRendererStats', () => {
  it('reads a WebGLRenderer-shaped info', () => {
    const stats = readRendererStats({
      isWebGLRenderer: true,
      info: {
        render: {calls: 7, triangles: 100, points: 2, lines: 3},
        memory: {geometries: 4, textures: 5},
        programs: [{}, {}],
      },
    })
    expect(stats).toEqual({
      backend: 'WebGL 2',
      drawCalls: 7,
      triangles: 100,
      points: 2,
      lines: 3,
      geometries: 4,
      textures: 5,
      programs: 2,
      memoryBytes: null,
    })
  })

  it('reads WebGPURenderer info per backend', () => {
    const info = {
      render: {calls: 900, drawCalls: 12, triangles: 50, points: 0, lines: 0},
      memory: {geometries: 1, textures: 2, programs: 3, total: 4096},
    }
    expect(
      readRendererStats({backend: {isWebGPUBackend: true}, info}),
    ).toMatchObject({
      backend: 'WebGPU',
      drawCalls: 12,
      programs: 3,
      memoryBytes: 4096,
    })
    expect(
      readRendererStats({backend: {isWebGLBackend: true}, info})?.backend,
    ).toBe('WebGPURenderer (WebGL 2)')
  })

  it('returns null without info', () => {
    expect(readRendererStats({})).toBeNull()
  })
})

function sampleScene() {
  const scene = new Group()
  scene.name = 'root'
  const a = new Group()
  a.name = 'Alpha'
  const a1 = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
  a1.name = 'Crate'
  a1.material.name = 'wood'
  const a2 = new Object3D()
  a2.name = 'Spare'
  a.add(a1, a2)
  const b = new Group()
  b.name = 'Beta'
  const helper = markDevtoolsObject(new Object3D())
  helper.name = 'gizmo'
  scene.add(a, b, helper)
  return {scene, a, a1, a2, b, helper}
}

describe('buildSceneTree', () => {
  it('lists expanded rows and skips helpers', () => {
    const {scene, a} = sampleScene()
    const collapsed = buildSceneTree({root: scene, expanded: new Set()})
    expect(names(collapsed)).toEqual(['root'])
    expect(objectRows(collapsed)[0]).toMatchObject({
      hasChildren: true,
      expanded: false,
    })

    const open = buildSceneTree({root: scene, expanded: new Set([scene, a])})
    expect(names(open)).toEqual(['root', 'Alpha', 'Crate', 'Spare', 'Beta'])
    expect(objectRows(open).map((r) => r.depth)).toEqual([0, 1, 2, 2, 1])
  })

  it('marks hidden subtrees', () => {
    const {scene, a, a1} = sampleScene()
    a.visible = false
    const rows = objectRows(
      buildSceneTree({root: scene, expanded: new Set([scene, a])}),
    )
    expect(rows.find((r) => r.object === a1)?.hidden).toBe(true)
    expect(rows.find((r) => r.name === 'Beta')?.hidden).toBe(false)
  })

  it('searches names, types and material names, keeping ancestors open', () => {
    const {scene} = sampleScene()
    const byName = buildSceneTree({
      root: scene,
      expanded: new Set(),
      query: 'CRATE',
    })
    expect(names(byName)).toEqual(['root', 'Alpha', 'Crate'])
    expect(objectRows(byName).every((r) => !r.hasChildren || r.expanded)).toBe(
      true,
    )

    expect(
      names(buildSceneTree({root: scene, expanded: new Set(), query: 'wood'})),
    ).toEqual(['root', 'Alpha', 'Crate'])
    expect(
      names(buildSceneTree({root: scene, expanded: new Set(), query: 'mesh'})),
    ).toEqual(['root', 'Alpha', 'Crate'])
    expect(
      names(buildSceneTree({root: scene, expanded: new Set(), query: 'gizmo'})),
    ).toEqual([])
  })

  it('caps rows with a "more" row', () => {
    const scene = new Group()
    for (let i = 0; i < MAX_TREE_ROWS + 50; i++) scene.add(new Object3D())
    const rows = buildSceneTree({root: scene, expanded: new Set([scene])})
    expect(rows).toHaveLength(MAX_TREE_ROWS + 1)
    expect(rows[rows.length - 1]).toEqual({kind: 'more', count: 51})
  })
})

describe('collectExpandedToDepth / computeSceneSignature', () => {
  it('expands the first levels', () => {
    const {scene, a, a1} = sampleScene()
    const expanded = collectExpandedToDepth(scene, 2)
    expect(expanded.has(scene)).toBe(true)
    expect(expanded.has(a)).toBe(true)
    expect(expanded.has(a1)).toBe(false)
  })

  it('changes with names, visibility and structure, not with transforms', () => {
    const {scene, a, a2} = sampleScene()
    const base = computeSceneSignature(scene)
    expect(computeSceneSignature(scene)).toBe(base)
    a.position.x = 4
    expect(computeSceneSignature(scene)).toBe(base)
    a.name = 'Renamed'
    const renamed = computeSceneSignature(scene)
    expect(renamed).not.toBe(base)
    a2.visible = false
    const hidden = computeSceneSignature(scene)
    expect(hidden).not.toBe(renamed)
    a.add(new Points(new BufferGeometry(), new PointsMaterial()))
    expect(computeSceneSignature(scene)).not.toBe(hidden)
  })
})
