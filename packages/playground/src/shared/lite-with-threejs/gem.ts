import {Color, Mesh, ShaderMaterial, Vector3, Vector4} from 'three'
import {ConvexGeometry} from 'three/examples/jsm/geometries/ConvexGeometry.js'

type Plane = {normal: Vector3; distance: number}

/**
 * A round brilliant, as a cutter would describe it: the angle of each facet and
 * a point it passes through. The mesh and the shader both come from this list.
 */
export type Cut = {
  /** Angles are in degrees from the table; heights are in the stone's own units. */
  crown: number
  pavilion: number
  star: number
  table: number
  girdle: number
}
/** The cut the stones were designed with. */
export const classicCut: Cut = {
  crown: 34.5,
  pavilion: 40.8,
  star: 22,
  table: 0.36,
  girdle: 0.04,
}

function brilliant({crown, pavilion, star, table, girdle}: Cut): Plane[] {
  const planes: Plane[] = []
  const facet = (turn: number, slope: number, radius: number, y: number) => {
    const azimuth = (turn / 16) * Math.PI * 2
    const tilt = (slope / 180) * Math.PI
    const normal = new Vector3(
      Math.sin(tilt) * Math.cos(azimuth),
      Math.cos(tilt),
      Math.sin(tilt) * Math.sin(azimuth),
    )
    planes.push({normal, distance: Math.sin(tilt) * radius + normal.y * y})
  }
  const corner = 1 / Math.cos(Math.PI / 16)
  facet(0, 0, 0, table)
  for (let i = 0; i < 8; i++) {
    facet(i * 2, crown, corner, girdle) // Crown mains
    facet(i * 2 + 1, star, 0.493, table) // Stars
    facet(i * 2, 180 - pavilion, corner, -girdle) // Pavilion mains
  }
  // The halves lean a little further than the mains they sit between.
  for (let i = 0; i < 16; i++) {
    facet(i + 0.5, crown + 6.5, 1, girdle) // Upper halves
    facet(i + 0.5, 90, 1, 0) // Girdle
    facet(i + 0.5, 180 - (pavilion + 1.5), 1, -girdle) // Lower halves
  }
  return planes
}

/** The corners of the solid: where three facets meet inside all the others. */
function corners(planes: Plane[]) {
  const points: Vector3[] = []
  for (let a = 0; a < planes.length; a++) {
    for (let b = a + 1; b < planes.length; b++) {
      const edge = planes[a].normal.clone().cross(planes[b].normal)
      if (edge.lengthSq() < 1e-6) continue
      for (let c = b + 1; c < planes.length; c++) {
        const size = edge.dot(planes[c].normal)
        if (Math.abs(size) < 1e-5) continue
        const point = planes[b].normal
          .clone()
          .cross(planes[c].normal)
          .multiplyScalar(planes[a].distance)
          .addScaledVector(
            planes[c].normal.clone().cross(planes[a].normal),
            planes[b].distance,
          )
          .addScaledVector(edge, planes[c].distance)
          .divideScalar(size)
        const isInside = planes.every(
          ({normal, distance}) => normal.dot(point) < distance + 1e-5,
        )
        const isNew = points.every((p) => p.distanceToSquared(point) > 1e-7)
        if (isInside && isNew) points.push(point)
      }
    }
  }
  return points
}

const vertexShader = `
varying vec3 vLocal;
varying vec3 vEye;
void main() {
  vLocal = position;
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

/**
 * Follows light through the stone. It bends on the way in, bounces off the
 * insides of the facets, and comes out somewhere else; red, green and blue each
 * take their own path, which is where a diamond's fire comes from.
 */
const fragmentShader = (facets: number) => `
#define FACETS ${facets}
uniform vec4 facets[FACETS];
uniform vec3 uRoomTint;
uniform float uBoxes[5];
uniform float uSparkle;
uniform float uBase;
uniform float uAmbient;
uniform float uSoftness;
uniform float uBoxSize;
uniform mat4 modelMatrix;
uniform vec3 uTint;
uniform float uIor;
uniform float uDispersion;
uniform float uDepth;
uniform float uLight;
uniform float uLightTurn;
varying vec3 vLocal;
varying vec3 vEye;

float softbox(vec3 ray, vec3 centre, vec2 size) {
  vec3 n = normalize(centre);
  float facing = dot(ray, n);
  if (facing < 0.02) return 0.0;
  vec3 hit = ray * length(centre) / facing;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.01), n));
  vec2 p = abs(vec2(dot(hit, right), dot(hit, cross(n, right))));
  size *= uBoxSize;
  vec2 inside = 1.0 - smoothstep(size - uSoftness, size + uSoftness, p);
  return inside.x * inside.y;
}

/** The room round the stone: black, with a few hard lights in it. */
float room(vec3 local) {
  vec3 ray = normalize(mat3(modelMatrix) * local);
  float c = cos(uLightTurn), s = sin(uLightTurn);
  ray.xz = mat2(c, -s, s, c) * ray.xz;
  float light = uBase + uAmbient * smoothstep(-0.2, 1.0, ray.y);
  light += uBoxes[0] * softbox(ray, vec3(-5.0, 5.0, 4.0), vec2(2.4, 1.6));
  light += uBoxes[1] * softbox(ray, vec3(6.0, 2.5, 3.0), vec2(0.8, 3.6));
  light += uBoxes[2] * softbox(ray, vec3(0.5, 7.0, -1.0), vec2(3.2, 1.0));
  light += uBoxes[3] * softbox(ray, vec3(-6.0, 0.5, -4.0), vec2(1.0, 3.0));
  light += uBoxes[4] * softbox(ray, vec3(3.0, -5.0, 4.0), vec2(2.6, 0.6));
  light += uSparkle * softbox(ray, vec3(-1.6, 4.0, 6.0), vec2(0.5, 0.5));
  light += uSparkle * softbox(ray, vec3(2.6, 6.0, 3.0), vec2(0.4, 0.4));
  return light * uLight;
}

float fresnel(float cosine, float f0) {
  return f0 + (1.0 - f0) * pow(1.0 - clamp(cosine, 0.0, 1.0), 5.0);
}

float trace(vec3 at, vec3 ray, vec3 normal, float ior) {
  float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
  vec3 dir = refract(ray, normal, 1.0 / ior);
  float left = 1.0, seen = 0.0, travelled = 0.0;
  for (int bounce = 0; bounce < 7; bounce++) {
    float nearest = 1e5;
    vec3 wall = vec3(0.0, 1.0, 0.0);
    for (int i = 0; i < FACETS; i++) {
      float towards = dot(facets[i].xyz, dir);
      if (towards < 1e-4) continue;
      float t = (facets[i].w - dot(facets[i].xyz, at)) / towards;
      if (t < nearest && t > 1e-4) { nearest = t; wall = facets[i].xyz; }
    }
    if (nearest > 1e4) break;
    at += dir * nearest;
    travelled += nearest;
    vec3 leaving = refract(dir, -wall, ior);
    float back = 1.0;
    if (dot(leaving, leaving) > 0.0) {
      back = fresnel(dot(leaving, wall), f0);
      seen += left * (1.0 - back) * room(leaving) * exp(-travelled * uDepth * 0.12);
    }
    left *= back;
    if (left < 0.01) break;
    dir = reflect(dir, -wall);
  }
  return seen;
}

void main() {
  vec3 ray = normalize(vLocal - vEye);
  // Whichever facet this point lies on.
  vec3 normal = vec3(0.0, 1.0, 0.0);
  float closest = 1e5;
  for (int i = 0; i < FACETS; i++) {
    float gap = abs(facets[i].w - dot(facets[i].xyz, vLocal));
    if (gap < closest) { closest = gap; normal = facets[i].xyz; }
  }
  vec3 inside = vec3(
    trace(vLocal, ray, normal, uIor - uDispersion),
    trace(vLocal, ray, normal, uIor),
    trace(vLocal, ray, normal, uIor + uDispersion * 1.4)
  );
  float f0 = pow((uIor - 1.0) / (uIor + 1.0), 2.0);
  float shine = fresnel(-dot(ray, normal), f0) * room(reflect(ray, normal));
  gl_FragColor = vec4((inside * uTint + shine) * uRoomTint, 1.0);
  #include <colorspace_fragment>
}
`

/**
 * What every stone shares: the facets, as uniforms so a new cut costs no shader
 * compile, and the room's lights.
 */
export const facets = {
  value: Array.from(
    {length: brilliant(classicCut).length},
    () => new Vector4(),
  ),
}
export const room = {
  uRoomTint: {value: new Color(1, 1, 1)},
  uBoxes: {value: [2.6, 3.4, 2.2, 1.8, 1.5]},
  uSparkle: {value: 5},
  uBase: {value: 0.008},
  uAmbient: {value: 0.05},
  uSoftness: {value: 0.12},
  uBoxSize: {value: 1},
}

const gems: Mesh[] = []
let lastCut = ''

/** Cuts every stone again: new facets for the shader and a new solid for the mesh. */
export function recut(cut: Cut) {
  const key = JSON.stringify(cut)
  if (key === lastCut) return
  lastCut = key
  const planes = brilliant(cut)
  planes.forEach(({normal, distance}, i) => {
    facets.value[i].set(normal.x, normal.y, normal.z, distance)
  })
  const geometry = new ConvexGeometry(corners(planes))
  for (const gem of gems) {
    gem.geometry.dispose()
    gem.geometry = geometry
  }
}

export function createGem(name: string, tint: string) {
  if (!lastCut) {
    const planes = brilliant(classicCut)
    planes.forEach(({normal, distance}, i) => {
      facets.value[i].set(normal.x, normal.y, normal.z, distance)
    })
    lastCut = JSON.stringify(classicCut)
    cutGeometry = new ConvexGeometry(corners(planes))
  }
  const gem = new Mesh(
    cutGeometry!,
    new ShaderMaterial({
      name,
      uniforms: {
        uTint: {value: new Color(tint)},
        uIor: {value: 2.2},
        uDispersion: {value: 0.05},
        uDepth: {value: 0.6},
        uLight: {value: 1},
        uLightTurn: {value: 0},
        facets,
        ...room,
      },
      vertexShader,
      fragmentShader: fragmentShader(facets.value.length),
    }),
  )
  gem.name = name
  gems.push(gem)
  return gem
}

let cutGeometry: ConvexGeometry | undefined
