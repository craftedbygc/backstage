import {types} from '@unseenco/backstage'
import {num} from '../../kit/props'
import {applyColor} from '../../kit/threeProps'
import {addLook, colorProp, numbers} from './props'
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
// How far, in radians, one latitude's clouds may drift ahead of another's.
const MAX_DRIFT = 0.4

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
  // The colour of the light itself.
  const uTint = {value: new Color(1, 1, 1)}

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
        uTurn: {value: 0},
        uDrift: {value: 0},
        uTint,
        uStormScale: {value: 1},
        uDetail: {value: 0.42},
        uPolar: {value: 0.6},
        uRimColor: {value: new Color(0.45, 0.65, 1.0)},
        uRimGlow: {value: 0.8},
        uEdgeColor: {value: new Color(1.0, 0.25, 0.06)},
        uEdgeGlow: {value: 0.06},
        uNightReach: {value: -0.12},
      },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uPale, uDeep, uShade, uTint, uRimColor, uEdgeColor;
        uniform float uPower, uBands, uStorm, uTurn, uDrift;
        uniform float uStormScale, uDetail, uPolar, uRimGlow, uEdgeGlow, uNightReach;
        varying vec3 vLocal, vWorld, vNormalWorld;
        ${noise}
        void main() {
          vec3 p = normalize(vLocal);
          float turn = uTurn + uDrift * sin(p.y * 9.0);
          vec3 q = vec3(p.x * cos(turn) - p.z * sin(turn), p.y, p.x * sin(turn) + p.z * cos(turn));
          // Bands, pulled out of line by the storms between them.
          float swirl = fbm(q * vec3(3.0, 9.0, 3.0) * uStormScale + fbm(q * vec3(4.0, 14.0, 4.0) * uStormScale) * 2.0) - 0.5;
          float lat = p.y + swirl * uStorm * 0.22;
          float band = 0.5 + 0.5 * sin(lat * uBands * 3.1416 + sin(lat * 17.0) * 0.8);
          band = mix(band, fbm(vec3(q.x * 2.0, lat * 34.0, q.z * 2.0)), uDetail);
          vec3 surface = mix(uDeep, uPale, smoothstep(0.12, 0.82, band));
          surface = mix(surface, uShade, smoothstep(0.55, 1.0, abs(p.y)) * uPolar);

          vec3 n = normalize(vNormalWorld);
          float day = dot(n, uSun);
          float light = smoothstep(uNightReach, 0.75, day);
          vec3 color = surface * light * uPower;
          // A red edge where the light comes through the most air.
          color += uEdgeColor * exp(-pow(day * 7.0, 2.0)) * uEdgeGlow * uPower;
          vec3 toEye = normalize(cameraPosition - vWorld);
          float rim = pow(1.0 - max(dot(n, toEye), 0.0), 3.0);
          color += uRimColor * rim * light * uRimGlow * uPower;
          gl_FragColor = vec4(color * uTint, 1.0);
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
        uTint,
        uReach: {value: 1.9},
        uSharp: {value: 3.2},
      },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uAir, uTint;
        uniform float uPower, uDensity, uReach, uSharp;
        varying vec3 vLocal, vWorld, vNormalWorld;
        void main() {
          vec3 toEye = normalize(cameraPosition - vWorld);
          vec3 n = normalize(vNormalWorld);
          float edge = clamp(dot(-n, toEye), 0.0, 1.0);
          float day = smoothstep(-0.35, 0.6, dot(n, uSun));
          gl_FragColor = vec4(uAir * pow(edge * uReach, uSharp) * day * uDensity * uPower * uTint, 1.0);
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
        uTint,
        uInner: {value: RINGS.inner},
        uOuter: {value: RINGS.outer},
        uGapAt: {value: 0.66},
        uGapWidth: {value: 0.022},
        uNightLit: {value: 0.02},
      },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uIce, uDust, uTint;
        uniform float uPower, uOpacity, uGrooves;
        uniform float uInner, uOuter, uGapAt, uGapWidth, uNightLit;
        varying vec3 vLocal, vWorld, vNormalWorld;
        ${noise}
        void main() {
          float at = (length(vLocal.xy) - uInner) / (uOuter - uInner);
          float fine = noise(vec3(at * uGrooves * 6.0, 1.0, 1.0));
          float broad = noise(vec3(at * uGrooves * 0.4, 5.0, 2.0));
          float dense = smoothstep(0.1, 0.75, broad * 0.65 + fine * 0.45);
          // The gap, and soft inner and outer edges.
          dense *= 1.0 - smoothstep(0.012, 0.0, abs(at - uGapAt) - uGapWidth);
          dense *= smoothstep(0.0, 0.12, at) * smoothstep(1.0, 0.94, at);

          // In the planet's shadow if the way to the sun passes through it.
          float along = dot(vWorld, uSun);
          float miss = length(vWorld - uSun * along);
          float lit = along > 0.0 ? 1.0 : smoothstep(${(RADIUS * 0.985).toFixed(
            3,
          )}, ${(RADIUS * 1.03).toFixed(3)}, miss);

          vec3 color = mix(uDust, uIce, fine * 0.6 + broad * 0.5) * (uNightLit + lit) * uPower;
          gl_FragColor = vec4(color * uTint, dense * uOpacity);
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
  const stars = createStars(2600)
  scene.add(system, atmosphere, stars)

  autoAddCamera(camera, sheet, {scene})
  for (const object of [system, planet, rings, atmosphere]) {
    autoAddObject(object, sheet)
  }

  // Where the sun is: round the planet by `phase`, and up or down by `height`.
  const sun = {phase: 0.42, height: 0.24, turn: 0, brightness: 1.25, power: 1}
  const aim = () => {
    const angle = sun.phase * Math.PI + sun.turn
    uSun.value.set(-Math.sin(angle), sun.height, Math.cos(angle)).normalize()
  }
  sheet
    .props({
      phase: types.number(0.42, {range: [-1, 1], nudgeMultiplier: 0.01}),
      brightness: types.number(1.25, {range: [0, 4], nudgeMultiplier: 0.01}),
    })
    .onValuesChange(({phase, brightness}) => {
      sun.phase = phase
      aim()
      sun.brightness = brightness
      uPower.value = brightness * sun.power
    })
  sheet
    .object('Sun', {
      power: num(1, 0, 4, 'power ×'),
      turn: num(0, -180, 180, 'turn °'),
      height: num(0.24, -1, 1),
      tint: colorProp(uTint.value),
    })
    .onValuesChange((v) => {
      sun.height = v.height
      sun.turn = (v.turn * Math.PI) / 180
      sun.power = v.power
      uPower.value = sun.brightness * v.power
      aim()
      applyColor(uTint.value, v.tint)
    })

  // What a planet is like to look at: its weather, its glow, its rings.
  const planetUniforms = planet.material.uniforms
  let spin = 0.02
  const ringUniforms = rings.material.uniforms
  sheet
    .object(
      'Planet / Weather',
      numbers([
        ['spin', 0.02, -0.3, 0.3],
        ['stormScale', 1, 0.3, 3],
        ['detail', 0.42, 0, 1],
        ['polarShade', 0.6, 0, 1],
        ['nightReach', -0.12, -1, 0.5, 'night reach'],
      ]),
    )
    .onValuesChange((v) => {
      spin = v.spin
      planetUniforms.uStormScale.value = v.stormScale
      planetUniforms.uDetail.value = v.detail
      planetUniforms.uPolar.value = v.polarShade
      planetUniforms.uNightReach.value = v.nightReach
    })
  sheet
    .object('Planet / Glow', {
      rimColor: colorProp(planetUniforms.uRimColor.value),
      rimGlow: num(0.8, 0, 3),
      edgeColor: colorProp(planetUniforms.uEdgeColor.value),
      edgeGlow: num(0.06, 0, 1),
    })
    .onValuesChange((v) => {
      applyColor(planetUniforms.uRimColor.value, v.rimColor)
      planetUniforms.uRimGlow.value = v.rimGlow
      applyColor(planetUniforms.uEdgeColor.value, v.edgeColor)
      planetUniforms.uEdgeGlow.value = v.edgeGlow
    })
  sheet
    .object(
      'Atmosphere / Shape',
      numbers([
        ['reach', 1.9, 0.5, 4, 'rim reach'],
        ['sharpness', 3.2, 0.5, 10],
      ]),
    )
    .onValuesChange((v) => {
      atmosphere.material.uniforms.uReach.value = v.reach
      atmosphere.material.uniforms.uSharp.value = v.sharpness
    })
  let ringed = [RINGS.inner, RINGS.outer].join('/')
  sheet
    .object(
      'Rings / Shape',
      numbers([
        ['inner', RINGS.inner, 3.1, 9],
        ['outer', RINGS.outer, 4, 14],
        ['gapAt', 0.66, 0, 1, 'gap position'],
        ['gapWidth', 0.022, 0, 0.2],
        ['nightGlow', 0.02, 0, 0.6, 'night side glow'],
      ]),
    )
    .onValuesChange((v) => {
      // The outer edge stays outside the inner one.
      const outer = Math.max(v.outer, v.inner + 0.3)
      const key = [v.inner, outer].join('/')
      if (key !== ringed) {
        ringed = key
        rings.geometry.dispose()
        rings.geometry = new RingGeometry(v.inner, outer, 256, 1)
      }
      ringUniforms.uInner.value = v.inner
      ringUniforms.uOuter.value = outer
      ringUniforms.uGapAt.value = v.gapAt
      ringUniforms.uGapWidth.value = v.gapWidth
      ringUniforms.uNightLit.value = v.nightGlow
    })

  const moons = createMoons(sheet, system, {uSun, uPower, uTint, vertexShader})

  // The sky behind: its colour and its stars.
  let counted = 2600
  sheet
    .object('Space', {
      color: colorProp(scene.background),
      stars: num(2600, 0, 8000),
      starSize: num(1.6, 0.5, 6),
      starColor: colorProp(new Color(1, 1, 1)),
      starBrightness: num(1, 0, 4),
    })
    .onValuesChange((v) => {
      applyColor(scene.background, v.color)
      const count = Math.round(v.stars)
      if (count !== counted) {
        counted = count
        stars.geometry.dispose()
        stars.geometry = createStarGeometry(count)
      }
      stars.material.size = v.starSize
      applyColor(stars.material.color, v.starColor)
      stars.material.color.multiplyScalar(v.starBrightness)
    })
  const look = addLook(sheet, {strength: 0.24, radius: 0.45, threshold: 1.1})

  return {
    scene,
    camera,
    look,
    onFrame(elapsed) {
      const turned = elapsed * spin
      planetUniforms.uTurn.value = turned % (Math.PI * 2)
      // Some latitudes turn up to 40% faster than others, and take turns at it.
      // Left to run one way, the drift winds the clouds into ever finer lines.
      planetUniforms.uDrift.value =
        MAX_DRIFT * Math.sin((turned * 0.4) / MAX_DRIFT)
      moons(elapsed)
    },
  }
}

function createStarGeometry(count) {
  const positions = []
  const colors = []
  for (let i = 0; i < count; i++) {
    // Evenly over a sphere, with most of them faint.
    const y = 1 - ((i + 0.5) / count) * 2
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
  return geometry
}

function createStars(count) {
  const stars = new Points(
    createStarGeometry(count),
    new PointsMaterial({size: 1.6, sizeAttenuation: false, vertexColors: true}),
  )
  stars.raycast = () => {}
  return stars
}

/** Moons, lit by the same sun. Raise `count` for more than one. */
function createMoons(sheet, system, {uSun, uPower, uTint, vertexShader}) {
  const material = new ShaderMaterial({
    name: 'Moon',
    uniforms: {uSun, uPower, uTint, uColor: {value: new Color(0xb8aea0)}},
    vertexShader,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun, uColor, uTint;
      uniform float uPower;
      varying vec3 vNormalWorld;
      void main() {
        float lit = smoothstep(-0.12, 0.75, dot(normalize(vNormalWorld), uSun));
        gl_FragColor = vec4(uColor * (0.02 + lit) * uPower * uTint, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
  const geometry = new SphereGeometry(1, 48, 32)
  const group = new Group()
  group.name = 'Moons'
  system.add(group)
  const object = sheet.object('Moons', {
    ...numbers([
      ['count', 1, 0, 10],
      ['orbit', 9.5, 4, 18, 'orbit (count > 0)'],
      ['size', 0.45, 0.1, 2, 'size (count > 0)'],
      ['speed', 2, -60, 60, 'speed °/s (count > 0)'],
      ['tilt', 0, -60, 60, 'tilt ° (count > 0)'],
    ]),
    color: colorProp(material.uniforms.uColor.value),
  })
  object.onValuesChange((v) => {
    applyColor(material.uniforms.uColor.value, v.color)
    const count = Math.round(v.count)
    while (group.children.length < count) {
      group.add(new Mesh(geometry, material))
    }
    group.children.forEach((moon, i) => {
      moon.visible = i < count
      moon.scale.setScalar(v.size * (1 - 0.35 * ((i * 0.618) % 1)))
    })
    group.rotation.x = (v.tilt * Math.PI) / 180
  })
  return (elapsed) => {
    const {count, orbit, speed} = object.value
    const n = Math.round(count)
    group.children.forEach((moon, i) => {
      // Each further out than the last, each at its own pace.
      const reach = orbit * (1 + 0.28 * i)
      const angle =
        (i / Math.max(n, 1)) * Math.PI * 2 +
        (elapsed * speed * Math.PI) / 180 / (1 + 0.5 * i)
      moon.position.set(Math.cos(angle) * reach, 0, Math.sin(angle) * reach)
    })
  }
}
