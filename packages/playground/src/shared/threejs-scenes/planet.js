import {types} from '@unseenco/backstage'
import {autoAddCamera, autoAddObject} from '@unseenco/backstage/threejs'
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'

const RADIUS = 3
const RINGS = {inner: 3.9, outer: 7.4}

/** Shader materials all the way, lit by the sheet's own props. */
export function createPlanet(sheet) {
  const scene = new Scene()
  scene.name = 'Planet'
  scene.background = new Color(0x020204)

  const camera = new PerspectiveCamera(30, 1, 0.1, 400)
  camera.name = 'Camera'
  camera.position.set(0, 2.2, 23)
  camera.lookAt(0, 0, 0)

  // One vector and one number, shared by every shader below.
  const uSun = {value: new Vector3(0, 0, 1)}
  const uPower = {value: 1}

  const vertexShader = /* glsl */ `
    varying vec3 vLocal;
    varying vec3 vWorld;
    varying vec3 vNormalWorld;
    void main() {
      vLocal = position;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      vNormalWorld = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `
  const noise = /* glsl */ `
    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }
    float noise(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
        f.z);
    }
    float fbm(vec3 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
      return v;
    }
  `

  const planet = new Mesh(
    new SphereGeometry(RADIUS, 160, 96),
    new ShaderMaterial({
      name: 'Cloud tops',
      uniforms: {
        uSun,
        uPower,
        uPale: {value: new Color(0xf2d9b8)},
        uDeep: {value: new Color(0x8a3d23)},
        uShade: {value: new Color(0x1d2b4a)},
        uBands: {value: 5.5},
        uStorm: {value: 0.5},
        uTime: {value: 0},
      },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uPale, uDeep, uShade;
        uniform float uPower, uBands, uStorm, uTime;
        varying vec3 vLocal, vWorld, vNormalWorld;
        ${noise}
        void main() {
          vec3 p = normalize(vLocal);
          float turn = uTime * 0.02 * (1.0 + 0.4 * sin(p.y * 9.0));
          vec3 q = vec3(p.x * cos(turn) - p.z * sin(turn), p.y, p.x * sin(turn) + p.z * cos(turn));
          // Bands, pulled out of line by the storms between them.
          float swirl = fbm(q * vec3(3.0, 9.0, 3.0) + fbm(q * vec3(4.0, 14.0, 4.0)) * 2.0) - 0.5;
          float lat = p.y + swirl * uStorm * 0.22;
          float band = 0.5 + 0.5 * sin(lat * uBands * 3.1416 + sin(lat * 17.0) * 0.8);
          band = mix(band, fbm(vec3(q.x * 2.0, lat * 34.0, q.z * 2.0)), 0.42);
          vec3 surface = mix(uDeep, uPale, smoothstep(0.12, 0.82, band));
          surface = mix(surface, uShade, smoothstep(0.55, 1.0, abs(p.y)) * 0.6);

          vec3 n = normalize(vNormalWorld);
          float day = dot(n, uSun);
          float light = smoothstep(-0.12, 0.75, day);
          vec3 color = surface * light * uPower;
          // A red edge where the light comes through the most air.
          color += vec3(1.0, 0.25, 0.06) * exp(-pow(day * 7.0, 2.0)) * 0.06 * uPower;
          vec3 toEye = normalize(cameraPosition - vWorld);
          float rim = pow(1.0 - max(dot(n, toEye), 0.0), 3.0);
          color += vec3(0.45, 0.65, 1.0) * rim * light * 0.8 * uPower;
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  )
  planet.name = 'Planet'

  const atmosphere = new Mesh(
    new SphereGeometry(RADIUS * 1.09, 96, 64),
    new ShaderMaterial({
      name: 'Atmosphere',
      side: BackSide,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uSun,
        uPower,
        uAir: {value: new Color(0x5f9dff)},
        uDensity: {value: 1.1},
      },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uAir;
        uniform float uPower, uDensity;
        varying vec3 vLocal, vWorld, vNormalWorld;
        void main() {
          vec3 toEye = normalize(cameraPosition - vWorld);
          vec3 n = normalize(vNormalWorld);
          float edge = clamp(dot(-n, toEye), 0.0, 1.0);
          float day = smoothstep(-0.35, 0.6, dot(n, uSun));
          gl_FragColor = vec4(uAir * pow(edge * 1.9, 3.2) * day * uDensity * uPower, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  )
  atmosphere.name = 'Atmosphere'

  const rings = new Mesh(
    new RingGeometry(RINGS.inner, RINGS.outer, 256, 1),
    new ShaderMaterial({
      name: 'Rings',
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSun,
        uPower,
        uIce: {value: new Color(0xe6d3bc)},
        uDust: {value: new Color(0x6d4a3a)},
        uOpacity: {value: 0.95},
        uGrooves: {value: 26},
      },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uIce, uDust;
        uniform float uPower, uOpacity, uGrooves;
        varying vec3 vLocal, vWorld, vNormalWorld;
        ${noise}
        void main() {
          float at = (length(vLocal.xy) - ${RINGS.inner.toFixed(1)}) / ${(
        RINGS.outer - RINGS.inner
      ).toFixed(1)};
          float fine = noise(vec3(at * uGrooves * 6.0, 1.0, 1.0));
          float broad = noise(vec3(at * uGrooves * 0.4, 5.0, 2.0));
          float dense = smoothstep(0.1, 0.75, broad * 0.65 + fine * 0.45);
          // The gap, and soft inner and outer edges.
          dense *= 1.0 - smoothstep(0.012, 0.0, abs(at - 0.66) - 0.022);
          dense *= smoothstep(0.0, 0.12, at) * smoothstep(1.0, 0.94, at);

          // In the planet's shadow if the way to the sun passes through it.
          float along = dot(vWorld, uSun);
          float miss = length(vWorld - uSun * along);
          float lit = along > 0.0 ? 1.0 : smoothstep(${(RADIUS * 0.985).toFixed(
            3,
          )}, ${(RADIUS * 1.03).toFixed(3)}, miss);

          vec3 color = mix(uDust, uIce, fine * 0.6 + broad * 0.5) * (0.02 + lit) * uPower;
          gl_FragColor = vec4(color, dense * uOpacity);
          #include <colorspace_fragment>
        }
      `,
    }),
  )
  rings.name = 'Rings'
  rings.rotation.x = -Math.PI / 2

  const system = new Group()
  system.name = 'System'
  system.rotation.set(0.34, 0, -0.38)
  system.add(planet, rings)
  scene.add(system, atmosphere, createStars())

  autoAddCamera(camera, sheet, {scene})
  for (const object of [system, planet, rings, atmosphere]) {
    autoAddObject(object, sheet)
  }

  sheet
    .props({
      phase: types.number(0.42, {range: [-1, 1], nudgeMultiplier: 0.01}),
      brightness: types.number(1.25, {range: [0, 4], nudgeMultiplier: 0.01}),
    })
    .onValuesChange(({phase, brightness}) => {
      const angle = phase * Math.PI
      uSun.value.set(-Math.sin(angle), 0.24, Math.cos(angle)).normalize()
      uPower.value = brightness
    })
  return {
    scene,
    camera,
    onFrame(elapsed) {
      planet.material.uniforms.uTime.value = elapsed
    },
  }
}

function createStars() {
  const positions = []
  const colors = []
  for (let i = 0; i < 2600; i++) {
    // Evenly over a sphere, with most of them faint.
    const y = 1 - ((i + 0.5) / 2600) * 2
    const angle = i * 2.39996 + Math.sin(i * 91.7) * 2
    const r = Math.sqrt(1 - y * y)
    positions.push(
      Math.cos(angle) * r * 180,
      y * 180,
      Math.sin(angle) * r * 180,
    )
    const value = 0.05 + ((Math.sin(i * 12.9898) * 43758.5453) % 1) ** 8 * 0.9
    colors.push(value, value * 0.96, value * 0.9)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  const stars = new Points(
    geometry,
    new PointsMaterial({size: 1.6, sizeAttenuation: false, vertexColors: true}),
  )
  stars.raycast = () => {}
  return stars
}
