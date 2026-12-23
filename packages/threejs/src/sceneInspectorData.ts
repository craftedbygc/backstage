import {Box3} from 'three'
import type {BufferGeometry, Material, Object3D} from 'three'
import {isHelperObject} from './debugObjects'
import {getObjectTypeLabel} from './objectTypes'
import {isRegisteredObject} from './objectRegistry'

// Pure readers for the scene inspector pane. Everything is duck-typed (`is*`
// flags, no `instanceof`) so it works with WebGL and WebGPU/node objects.

type Loose = Record<string, unknown>

const asLoose = (value: unknown): Loose => value as Loose

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

export type AttributeInfo = {
  name: string
  itemSize: number
  count: number
  arrayType: string
}

export type GeometryInfo = {
  type: string
  vertices: number
  triangles: number
  indexed: boolean
  attributes: AttributeInfo[]
  morphAttributes: string[]
  groups: number
  /** `[x, y, z]` size, or null when it would need a big scan. */
  boundingBoxSize: [number, number, number] | null
}

/** Bounding boxes are computed on the fly below this vertex count. */
const BOUNDS_VERTEX_LIMIT = 200_000

type AttributeLike = {
  itemSize: number
  count: number
  array?: {constructor: {name: string}}
  data?: {array?: {constructor: {name: string}}}
}

function geometryCounts(geometry: BufferGeometry): {
  vertices: number
  triangles: number
  indexed: boolean
} {
  const position = geometry.getAttribute?.('position') as
    AttributeLike | undefined
  const vertices = position?.count ?? 0
  const index = geometry.getIndex?.() ?? geometry.index
  const indexed = !!index
  return {
    vertices,
    indexed,
    triangles: Math.floor((indexed ? index!.count : vertices) / 3),
  }
}

export function describeGeometry(geometry: BufferGeometry): GeometryInfo {
  const {vertices, triangles, indexed} = geometryCounts(geometry)

  const attributes: AttributeInfo[] = Object.entries(
    geometry.attributes ?? {},
  ).map(([name, attribute]) => {
    const a = attribute as unknown as AttributeLike
    return {
      name,
      itemSize: a.itemSize,
      count: a.count,
      arrayType: (a.array ?? a.data?.array)?.constructor?.name ?? 'unknown',
    }
  })

  let boundingBoxSize: GeometryInfo['boundingBoxSize'] = null
  const size = (box: Box3): [number, number, number] => [
    box.max.x - box.min.x,
    box.max.y - box.min.y,
    box.max.z - box.min.z,
  ]
  if (geometry.boundingBox) {
    if (!geometry.boundingBox.isEmpty()) {
      boundingBoxSize = size(geometry.boundingBox)
    }
  } else if (vertices > 0 && vertices < BOUNDS_VERTEX_LIMIT) {
    // A local box: the user's geometry is left without a cached boundingBox.
    const box = new Box3().setFromBufferAttribute(
      geometry.getAttribute('position') as never,
    )
    if (!box.isEmpty()) boundingBoxSize = size(box)
  }

  return {
    type: geometry.type || 'BufferGeometry',
    vertices,
    triangles,
    indexed,
    attributes,
    morphAttributes: Object.keys(geometry.morphAttributes ?? {}),
    groups: geometry.groups?.length ?? 0,
    boundingBoxSize,
  }
}

// ---------------------------------------------------------------------------
// Material
// ---------------------------------------------------------------------------

export type TextureInfo = {
  slot: string
  width: number
  height: number
  colorSpace: string
  name: string
}

export type MaterialInfo = {
  type: string
  name: string
  uuid: string
  flags: string[]
  textures: TextureInfo[]
  uniformCount: number
  /** `*Node` slots of node materials that hold a node. */
  nodeSlots: string[]
}

const SIDE_LABELS: Record<number, string> = {1: 'back side', 2: 'double sided'}
const BLENDING_LABELS: Record<number, string> = {
  0: 'none',
  2: 'additive',
  3: 'subtractive',
  4: 'multiply',
  5: 'custom',
}

function textureSize(texture: Loose): {width: number; height: number} {
  let image = texture.image as Loose | Loose[] | null | undefined
  if (Array.isArray(image)) image = image[0] // cube textures
  const mipmap = (texture.mipmaps as Loose[] | undefined)?.[0]
  const source = (image ?? mipmap ?? {}) as Loose
  const width = Number(source.width ?? source.videoWidth ?? 0)
  const height = Number(source.height ?? source.videoHeight ?? 0)
  return {width: width || 0, height: height || 0}
}

function describeTexture(slot: string, texture: Loose): TextureInfo {
  return {
    slot,
    ...textureSize(texture),
    colorSpace:
      typeof texture.colorSpace === 'string' ? texture.colorSpace : '',
    name: typeof texture.name === 'string' ? texture.name : '',
  }
}

export function describeMaterial(material: Material): MaterialInfo {
  const m = asLoose(material)

  const flags: string[] = []
  if (m.transparent === true) flags.push('transparent')
  const side = SIDE_LABELS[m.side as number]
  if (side) flags.push(side)
  if (m.depthWrite === false) flags.push('depthWrite off')
  if (m.wireframe === true) flags.push('wireframe')
  if (typeof m.alphaTest === 'number' && m.alphaTest > 0) {
    flags.push(`alphaTest ${m.alphaTest}`)
  }
  const blending = BLENDING_LABELS[m.blending as number]
  if (blending) flags.push(`blending ${blending}`)

  const textures: TextureInfo[] = []
  const nodeSlots: string[] = []
  for (const key of Object.keys(m)) {
    const value = m[key]
    if (!value || typeof value !== 'object') continue
    if ((value as Loose).isTexture === true) {
      textures.push(describeTexture(key, value as Loose))
    } else if (key.endsWith('Node')) {
      nodeSlots.push(key)
    }
  }

  const uniforms = m.uniforms as Record<string, {value?: unknown}> | undefined
  let uniformCount = 0
  if (uniforms && typeof uniforms === 'object') {
    for (const [name, uniform] of Object.entries(uniforms)) {
      uniformCount++
      const value = uniform?.value
      if (value && (value as Loose).isTexture === true) {
        textures.push(describeTexture(`uniforms.${name}`, value as Loose))
      }
    }
  }

  return {
    type: material.type || 'Material',
    name: material.name ?? '',
    uuid: material.uuid,
    flags,
    textures,
    uniformCount,
    nodeSlots,
  }
}

/** Materials of an object as an array (empty when it has none). */
export function getObjectMaterials(object: Object3D): Material[] {
  const material = (object as unknown as {material?: Material | Material[]})
    .material
  if (!material) return []
  return Array.isArray(material) ? material : [material]
}

// ---------------------------------------------------------------------------
// Object
// ---------------------------------------------------------------------------

export type ObjectInfo = {
  typeLabel: string
  name: string
  uuid: string
  worldPosition: [number, number, number]
  visible: boolean
  layers: number[]
  renderOrder: number
  castShadow: boolean
  receiveShadow: boolean
  frustumCulled: boolean
  instanceCount: number | null
  childCount: number
  descendantCount: number
  subtreeTriangles: number
}

export function readWorldPosition(object: Object3D): [number, number, number] {
  // Read the cached matrix: no matrix updates on the user's scene.
  const e = object.matrixWorld.elements
  return [e[12], e[13], e[14]]
}

function enabledLayers(mask: number): number[] {
  const layers: number[] = []
  for (let i = 0; i < 32; i++) if ((mask >>> i) & 1) layers.push(i)
  return layers
}

function getInstanceCount(object: Object3D): number | null {
  const o = asLoose(object)
  if (o.isInstancedMesh === true) return Number(o.count)
  if (o.isBatchedMesh === true) {
    return typeof o.instanceCount === 'number' ? o.instanceCount : null
  }
  return null
}

/** Triangles an object draws itself (instances multiplied). */
function ownTriangles(object: Object3D): number {
  const o = asLoose(object)
  if (o.isMesh !== true || !o.geometry) return 0
  const {triangles} = geometryCounts(o.geometry as BufferGeometry)
  return triangles * (o.isInstancedMesh === true ? Number(o.count) : 1)
}

export function describeObject(object: Object3D): ObjectInfo {
  let descendantCount = 0
  let subtreeTriangles = ownTriangles(object)
  const walk = (parent: Object3D) => {
    for (const child of parent.children) {
      if (isHelperObject(child)) continue
      descendantCount++
      subtreeTriangles += ownTriangles(child)
      walk(child)
    }
  }
  walk(object)

  return {
    typeLabel: getObjectTypeLabel(object),
    name: object.name,
    uuid: object.uuid,
    worldPosition: readWorldPosition(object),
    visible: object.visible,
    layers: enabledLayers(object.layers.mask),
    renderOrder: object.renderOrder,
    castShadow: object.castShadow,
    receiveShadow: object.receiveShadow,
    frustumCulled: object.frustumCulled,
    instanceCount: getInstanceCount(object),
    childCount: object.children.length,
    descendantCount,
    subtreeTriangles,
  }
}

// ---------------------------------------------------------------------------
// Renderer stats
// ---------------------------------------------------------------------------

export type RendererStats = {
  backend: string
  drawCalls: number
  triangles: number
  points: number
  lines: number
  geometries: number
  textures: number
  programs: number | null
  /** WebGPURenderer only. */
  memoryBytes: number | null
}

const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

export function getBackendName(renderer: unknown): string {
  const r = asLoose(renderer)
  if (r.isWebGLRenderer === true) {
    const capabilities = r.capabilities as {isWebGL2?: boolean} | undefined
    return capabilities?.isWebGL2 === false ? 'WebGL 1' : 'WebGL 2'
  }
  const backend = r.backend as Loose | undefined
  if (backend?.isWebGPUBackend === true) return 'WebGPU'
  if (backend?.isWebGLBackend === true) return 'WebGPURenderer (WebGL 2)'
  return 'Unknown renderer'
}

/**
 * Normalises `renderer.info`. WebGLRenderer: `render.calls`, `programs[]`,
 * `memory.{geometries,textures}`. WebGPURenderer: `render.drawCalls` (the
 * frame's count; `render.calls` is a running total), `memory.programs`,
 * `memory.total`.
 */
export function readRendererStats(renderer: unknown): RendererStats | null {
  const info = asLoose(asLoose(renderer).info)
  if (!info || typeof info !== 'object' || !info.render) return null
  const render = asLoose(info.render)
  const memory = asLoose(info.memory ?? {})
  const programs = info.programs as unknown[] | null | undefined

  return {
    backend: getBackendName(renderer),
    drawCalls: num(render.drawCalls ?? render.calls),
    triangles: num(render.triangles),
    points: num(render.points),
    lines: num(render.lines),
    geometries: num(memory.geometries),
    textures: num(memory.textures),
    programs: Array.isArray(programs)
      ? programs.length
      : typeof memory.programs === 'number'
        ? memory.programs
        : null,
    memoryBytes: typeof memory.total === 'number' ? memory.total : null,
  }
}

// ---------------------------------------------------------------------------
// Scene tree
// ---------------------------------------------------------------------------

export type ObjectRow = {
  kind: 'object'
  object: Object3D
  depth: number
  hasChildren: boolean
  expanded: boolean
  name: string
  typeLabel: string
  registered: boolean
  /** The object or an ancestor has `visible = false`. */
  hidden: boolean
}

export type MoreRow = {kind: 'more'; count: number}

export type TreeRow = ObjectRow | MoreRow

/** Most rows rendered at once. */
export const MAX_TREE_ROWS = 2000

export type BuildSceneTreeOptions = {
  root: Object3D
  expanded: ReadonlySet<Object3D>
  query?: string
  maxRows?: number
}

function materialNames(object: Object3D): string[] {
  return getObjectMaterials(object).map((material) => material.name ?? '')
}

function matchesQuery(object: Object3D, query: string): boolean {
  return (
    object.name.toLowerCase().includes(query) ||
    getObjectTypeLabel(object).toLowerCase().includes(query) ||
    materialNames(object).some((name) => name.toLowerCase().includes(query))
  )
}

function visibleChildren(object: Object3D): Object3D[] {
  return object.children.filter((child) => !isHelperObject(child))
}

export function buildSceneTree(options: BuildSceneTreeOptions): TreeRow[] {
  const {root, expanded, maxRows = MAX_TREE_ROWS} = options
  const query = options.query?.trim().toLowerCase() ?? ''
  const rows: TreeRow[] = []
  let omitted = 0

  const push = (row: ObjectRow) => {
    if (rows.length < maxRows) rows.push(row)
    else omitted++
  }

  if (!query) {
    const visit = (object: Object3D, depth: number, parentHidden: boolean) => {
      const children = visibleChildren(object)
      const isExpanded = children.length > 0 && expanded.has(object)
      const hidden = parentHidden || !object.visible
      push({
        kind: 'object',
        object,
        depth,
        hasChildren: children.length > 0,
        expanded: isExpanded,
        name: object.name,
        typeLabel: getObjectTypeLabel(object),
        registered: isRegisteredObject(object),
        hidden,
      })
      if (isExpanded) {
        for (const child of children) visit(child, depth + 1, hidden)
      }
    }
    visit(root, 0, false)
  } else {
    // Matches and their ancestors, everything shown open.
    const keep = new Set<Object3D>()
    const mark = (object: Object3D): boolean => {
      let any = matchesQuery(object, query)
      for (const child of visibleChildren(object)) {
        if (mark(child)) any = true
      }
      if (any) keep.add(object)
      return any
    }
    mark(root)

    const visit = (object: Object3D, depth: number, parentHidden: boolean) => {
      const children = visibleChildren(object).filter((c) => keep.has(c))
      const hidden = parentHidden || !object.visible
      push({
        kind: 'object',
        object,
        depth,
        hasChildren: children.length > 0,
        expanded: children.length > 0,
        name: object.name,
        typeLabel: getObjectTypeLabel(object),
        registered: isRegisteredObject(object),
        hidden,
      })
      for (const child of children) visit(child, depth + 1, hidden)
    }
    if (keep.has(root)) visit(root, 0, false)
  }

  if (omitted > 0) rows.push({kind: 'more', count: omitted})
  return rows
}

/** How many objects the tree can show under `root`, not counting `root`. */
export function countSceneObjects(root: Object3D): number {
  let count = 0
  for (const child of visibleChildren(root)) {
    count += 1 + countSceneObjects(child)
  }
  return count
}

/** Everything under `root` down to `depth` levels, for the default expansion. */
export function collectExpandedToDepth(
  root: Object3D,
  depth: number,
): Set<Object3D> {
  const expanded = new Set<Object3D>()
  const visit = (object: Object3D, level: number) => {
    if (level >= depth) return
    expanded.add(object)
    for (const child of visibleChildren(object)) visit(child, level + 1)
  }
  visit(root, 0)
  return expanded
}

/**
 * Cheap hash of what the tree shows (ids, names, visibility, child counts,
 * registered flag); changes when a re-render is due.
 */
export function computeSceneSignature(root: Object3D): number {
  let hash = 2166136261
  const mix = (value: number) => {
    hash = Math.imul(hash ^ (value | 0), 16777619)
  }
  const visit = (object: Object3D) => {
    mix(object.id)
    mix(object.visible ? 1 : 0)
    mix(object.children.length)
    mix(isRegisteredObject(object) ? 1 : 0)
    const name = object.name
    mix(name.length)
    for (let i = 0; i < name.length; i++) mix(name.charCodeAt(i))
    for (const child of object.children) {
      if (!isHelperObject(child)) visit(child)
    }
  }
  visit(root)
  return hash >>> 0
}
