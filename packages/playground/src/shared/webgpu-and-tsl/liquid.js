import {MeshPhysicalNodeMaterial} from 'three/webgpu'
import {
  Fn,
  cos,
  cross,
  dot,
  mix,
  mx_noise_float,
  normalGeometry,
  normalLocal,
  normalView,
  normalize,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  time,
  transformNormalToView,
  varying,
  vec3,
} from 'three/tsl'

/**
 * Liquid metal with an oil film on it. `shared` is the uniform map both forms
 * read, `local` belongs to one of them.
 */
export function createLiquidMaterial(name, shared, local) {
  const material = new MeshPhysicalNodeMaterial({
    metalness: 1,
    roughness: 0.13,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  })
  material.name = name

  // How far the surface stands out from the shape at a point.
  const height = Fn(([at]) => {
    const p = at.mul(shared.uFineness)
    const drift = vec3(0, time.mul(0.16), time.mul(0.11))
    const warp = mx_noise_float(p.mul(0.7).add(drift))
    const swell = mx_noise_float(p.add(warp.mul(0.9)).sub(drift))
    const ripple = mx_noise_float(p.mul(3.4).add(warp.mul(2)).add(drift.mul(3)))
    return swell
      .mul(shared.uSwell)
      .add(ripple.mul(local.uRipple).mul(shared.uSwell))
  })

  material.positionNode = positionLocal.add(
    normalLocal.mul(height(positionLocal)),
  )

  // Moving the vertices leaves the old normals behind. The slope of the height,
  // measured across the surface, gives the new ones, per pixel.
  const surfaceNormal = Fn(() => {
    const at = varying(positionGeometry)
    const n = normalize(varying(normalGeometry))
    const across = normalize(cross(n, vec3(0.31, 0.9, 0.29)))
    const along = cross(n, across)
    const step = 0.012
    const here = height(at)
    const slopeX = height(at.add(across.mul(step)))
      .sub(here)
      .div(step)
    const slopeY = height(at.add(along.mul(step)))
      .sub(here)
      .div(step)
    return normalize(n.sub(across.mul(slopeX)).sub(along.mul(slopeY)))
  })
  material.normalNode = transformNormalToView(surfaceNormal())
  material.clearcoatNormalNode = material.normalNode

  // Thin film: light travels further through the oil at a glancing angle, so the
  // colour it cancels slides along the spectrum.
  const facing = dot(normalView, positionViewDirection).clamp()
  const path = shared.uFilm.mul(facing.mul(0.75).add(0.25)).add(local.uShift)
  const spectrum = cos(path.add(vec3(0, 0.33, 0.67)).mul(Math.PI * 2))
    .mul(0.5)
    .add(0.5)
  const film = spectrum.mul(0.9).add(0.1)
  material.colorNode = mix(
    shared.uTint,
    film,
    facing.oneMinus().mul(1.5).add(0.35).clamp(),
  )
  material.emissiveNode = film.mul(facing.oneMinus().pow(3)).mul(local.uGlow)
  return material
}
