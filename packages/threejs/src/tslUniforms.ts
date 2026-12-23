import type {Material} from 'three'
import type {UniformLike, UniformMap} from './uniformProps'

type NodeLike = UniformLike & {
  isNode?: boolean
  isUniformNode?: boolean
  name?: string
  updateType?: string
  getChildren?: () => Iterable<NodeLike>
}

const isNode = (value: unknown): value is NodeLike =>
  typeof value === 'object' &&
  value !== null &&
  (value as NodeLike).isNode === true

/** three fills these in itself before each frame, render or object. */
const isRendererDriven = (node: NodeLike) =>
  node.updateType !== undefined && node.updateType !== 'none'

/**
 * Named TSL uniforms (`uniform(1).setName('uGlow')`) in a node material's graph.
 * What is inside an `Fn()` isn't there until the shader has been built, except
 * for what is passed to it, so those uniforms have to be listed by hand.
 */
export function findNamedUniforms(material: Material): UniformMap {
  const found: UniformMap = {}
  const seen = new Set<NodeLike>()
  const queue: NodeLike[] = []

  for (const value of Object.values(material))
    if (isNode(value)) queue.push(value)

  for (let node = queue.pop(); node; node = queue.pop()) {
    // Shared nodes make the graph far smaller than its tree: visit each once.
    if (seen.has(node)) continue
    seen.add(node)

    const name = node.name?.trim()
    if (node.isUniformNode === true && name && !isRendererDriven(node)) {
      found[name] ??= node
    }
    if (typeof node.getChildren === 'function') {
      for (const child of node.getChildren())
        if (isNode(child)) queue.push(child)
    }
  }
  return found
}

/**
 * Which Backstage object has each uniform node, so one that several materials
 * read is only found for the first of them.
 */
const ownerByNode = new WeakMap<object, string>()
const nodesByOwner = new Map<string, Set<object>>()

export function claimUniforms(uniforms: UniformMap, owner: string): void {
  let nodes = nodesByOwner.get(owner)
  if (!nodes) {
    nodes = new Set()
    nodesByOwner.set(owner, nodes)
  }
  for (const uniform of Object.values(uniforms)) {
    if (!isNode(uniform)) continue
    ownerByNode.set(uniform, owner)
    nodes.add(uniform)
  }
}

export function releaseUniforms(owner: string): void {
  for (const node of nodesByOwner.get(owner) ?? []) {
    if (ownerByNode.get(node) === owner) ownerByNode.delete(node)
  }
  nodesByOwner.delete(owner)
}

/**
 * The uniforms a material shows: the ones given by hand, then the named ones in
 * its graph that no other object has.
 */
export function collectMaterialUniforms(
  material: Material,
  given: UniformMap | undefined,
  owner: string,
): UniformMap | undefined {
  const givenNodes = new Set<unknown>(Object.values(given ?? {}))
  const result: UniformMap = {...given}
  for (const [name, node] of Object.entries(findNamedUniforms(material))) {
    if (name in result || givenNodes.has(node)) continue
    const currentOwner = ownerByNode.get(node)
    if (currentOwner !== undefined && currentOwner !== owner) continue
    result[name] = node
  }
  return Object.keys(result).length > 0 ? result : undefined
}

// --- Props a node replaces -------------------------------------------------

const OVERRIDES: Record<string, string[]> = {
  colorNode: ['color', 'map'],
  opacityNode: ['opacity', 'alphaMap'],
  alphaTestNode: ['alphaTest'],
  normalNode: ['normalMap', 'normalScale', 'bumpMap', 'bumpScale'],
  aoNode: ['aoMap', 'aoMapIntensity'],
  emissiveNode: ['emissive', 'emissiveIntensity', 'emissiveMap'],
  metalnessNode: ['metalness', 'metalnessMap'],
  roughnessNode: ['roughness', 'roughnessMap'],
  clearcoatNode: ['clearcoat', 'clearcoatMap'],
  clearcoatRoughnessNode: ['clearcoatRoughness', 'clearcoatRoughnessMap'],
  clearcoatNormalNode: ['clearcoatNormalMap', 'clearcoatNormalScale'],
  sheenNode: ['sheen', 'sheenColor', 'sheenColorMap'],
  sheenRoughnessNode: ['sheenRoughness', 'sheenRoughnessMap'],
  iridescenceNode: ['iridescence', 'iridescenceMap'],
  iridescenceIORNode: ['iridescenceIOR'],
  iridescenceThicknessNode: [
    'iridescenceThicknessRange',
    'iridescenceThicknessMap',
  ],
  specularIntensityNode: ['specularIntensity', 'specularIntensityMap'],
  specularColorNode: ['specularColor', 'specularColorMap'],
  iorNode: ['ior'],
  transmissionNode: ['transmission', 'transmissionMap'],
  thicknessNode: ['thickness', 'thicknessMap'],
  attenuationDistanceNode: ['attenuationDistance'],
  attenuationColorNode: ['attenuationColor'],
  dispersionNode: ['dispersion'],
  anisotropyNode: ['anisotropy', 'anisotropyRotation', 'anisotropyMap'],
  shininessNode: ['shininess'],
  specularNode: ['specular', 'specularMap'],
  rotationNode: ['rotation'],
  sizeNode: ['size'],
  dashSizeNode: ['dashSize'],
  gapSizeNode: ['gapSize'],
  dashScaleNode: ['scale'],
}

/** Every prop above: a `fragmentNode` writes the pixel without reading any. */
const ALL_LOOKS = Object.values(OVERRIDES).flat()

/** Material props that do nothing, because a node is used instead of them. */
export function findOverriddenProps(material: Material): Set<string> {
  const record = material as unknown as Record<string, unknown>
  if (isNode(record.fragmentNode)) return new Set(ALL_LOOKS)
  return new Set(
    Object.keys(OVERRIDES).flatMap((slot) =>
      isNode(record[slot]) ? OVERRIDES[slot] : [],
    ),
  )
}
