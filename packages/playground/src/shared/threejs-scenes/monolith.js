import {types} from '@unseenco/backstage'
import {colour, num} from '../../kit/props'
import {applyColor} from '../../kit/threeProps'
import {addLook, numbers, setUniforms} from './props'
import {autoAddCamera, autoAddObject} from '@unseenco/backstage/threejs'
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  FogExp2,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  TextureLoader,
  Vector2,
} from 'three'
import {Reflector} from 'three/examples/jsm/objects/Reflector.js'
import noiseTextureUrl from './textures/noise.jpg?url'

/**
 * A slab standing in shallow water at night. Between them its objects cover
 * what `autoAddObject()` has to handle: a shared material, a shader material, an
 * instanced mesh, a texture made in code and an object with no geometry.
 */
export async function createMonolith(sheet, environment) {
  const scene = new Scene()
  scene.name = 'Monolith'
  scene.fog = new FogExp2(0x0a1216, 0.028)
  scene.environment = environment
  scene.environmentIntensity = 0.5
  const moonlight = new HemisphereLight(0x7fa6b8, 0x05070a, 0.35)
  scene.add(moonlight)

  const camera = new PerspectiveCamera(30, 1, 0.1, 400)
  camera.name = 'Camera'
  camera.position.set(0, 1.5, 21)
  camera.lookAt(0, 2.7, 0)

  const noise = await new TextureLoader().loadAsync(noiseTextureUrl)
  noise.wrapS = noise.wrapT = RepeatWrapping

  const sky = createSky(noise)
  const water = createWater(noise)
  const {stones, layout: scatterStones} = createStones()
  const {slab, seam, glow} = createSlab()
  const {pylons, rebuild: rebuildPylons} = createPylons()
  const [pylonLeft, pylonRight] = pylons

  // What the seam throws on the stones. Just inside the slab, which stays black.
  const spill = new PointLight(0xffffff, 0, 60, 1.7)
  spill.position.set(0.42, 1.6, 0.1)

  // An empty object the searchlight follows: move it with the gizmo.
  const target = new Object3D()
  target.name = 'Light target'
  target.position.set(-7, 0, 3)
  const spot = new SpotLight(0xcfe6ee, 600, 0, 0.3, 0.8, 1.5)
  spot.position.set(-13, 11, 11)
  spot.target = target

  const site = new Group()
  site.name = 'Site'
  site.add(slab, pylonLeft, pylonRight)
  scene.add(sky, water, stones, site, spill, spot, target)

  autoAddCamera(camera, sheet, {scene})
  for (const object of [site, slab, seam, stones, water, sky]) {
    autoAddObject(object, sheet)
  }
  // Both pylons use the same named material, so it gets an object of its own
  // under "Shared Materials" and shows up in the props of each pylon.
  autoAddObject(pylonLeft, sheet)
  autoAddObject(pylonRight, sheet)

  // `additionalConfig` adds your own props next to the automatic ones.
  const targetObject = autoAddObject(target, sheet, {
    additionalConfig: {
      light: {
        power: types.number(600, {range: [0, 2000]}),
        flicker: types.number(0, {range: [0, 1], nudgeMultiplier: 0.01}),
      },
    },
    // Not saved with the project: handy for trying something out.
    transient: ['light.flicker'],
  })
  let light = {power: 600, flicker: 0}
  targetObject.onValuesChange((values) => {
    light = values.light
  })

  // The water and the sky fade into the same haze. (An object, not a sheet
  // prop: those are out of an AI agent's reach.)
  sheet
    .object('Fog', {
      fog: types.number(0.028, {range: [0, 0.1], nudgeMultiplier: 0.001}),
      haze: types.rgba({r: 0.04, g: 0.07, b: 0.086, a: 1}),
    })
    .onValuesChange(({fog, haze: {r, g, b}}) => {
      scene.fog.density = fog
      scene.fog.color.setRGB(r, g, b, SRGBColorSpace)
      for (const {material} of [sky, water]) {
        material.uniforms.uHaze.value.copy(scene.fog.color)
      }
      water.material.uniforms.uFog.value = fog
    })

  // What else a person would change: the weather, the water, the light.
  const skyMaps = [sky.material.uniforms, water.material.uniforms]
  sheet
    .object(
      'Night sky',
      numbers([
        ['starDensity', 0.07, 0, 0.5, 'stars'],
        ['starSize', 0.16, 0.04, 0.5],
        ['starScale', 130, 20, 400],
        ['twinkle', 0.3, 0, 1],
        ['cloudScale', 0.16, 0.02, 1],
        ['cloudSpeed', 0.0012, -0.02, 0.02],
        ['coverage', 0.43, 0, 0.8, 'cloud coverage'],
        ['horizonHeight', 0.62, 0.1, 1.5],
        ['glowTightness', 5, 0.5, 20, 'horizon glow tightness'],
        ['glowTurn', 0, -180, 180, 'horizon glow turn'],
      ]),
    )
    .onValuesChange((v) => {
      const turn = (v.glowTurn * Math.PI) / 180
      const uniforms = {
        uStarCut: 1 - v.starDensity,
        uStarSize: v.starSize,
        uStarGrid: v.starScale,
        uTwinkle: v.twinkle,
        uCloudScale: v.cloudScale,
        uCloudSpeed: v.cloudSpeed,
        uCloudLow: 0.85 - v.coverage,
        uRise: v.horizonHeight,
        uGlowPower: v.glowTightness,
      }
      setUniforms(
        skyMaps,
        uniforms,
        Object.keys(uniforms).map((key) => [key]),
      )
      // The glow is behind the slab, and it is the same one in the sky and the water.
      for (const map of skyMaps) {
        map.uGlowDir.value.set(Math.sin(turn), -Math.cos(turn))
      }
    })
  sheet
    .object(
      'Night water',
      numbers([
        ['rippleScale', 1, 0.2, 5, 'ripple scale ×'],
        ['rippleSpeed', 1, 0, 5, 'ripple speed ×'],
        ['saltScale', 1, 0.2, 5, 'salt scale ×'],
        ['reflection', 0.25, 0, 1],
        ['blur', 0.0035, 0, 0.02, 'reflection blur'],
        ['saltStrength', 0.7, 0, 1],
      ]),
    )
    .onValuesChange((v) => {
      const uniforms = water.material.uniforms
      uniforms.uRippleScale.value = v.rippleScale
      uniforms.uRippleSpeed.value = v.rippleSpeed
      uniforms.uSaltScale.value = v.saltScale
      uniforms.uMirror.value = v.reflection
      uniforms.uBlur.value = v.blur
      uniforms.uCrust.value = v.saltStrength
    })

  let aura = {aura: 0.075, spill: 6}
  sheet
    .object(
      'Seam / Aura',
      numbers([
        ['aura', 0.075, 0, 0.5, 'haze power'],
        ['haze', 0.03, 0, 0.3, 'haze strength'],
        ['hazeTightness', 1.5, 0.3, 6],
        ['coreTightness', 9, 2, 40],
        ['spill', 6, 0, 30, 'light on stones'],
        ['reach', 60, 5, 200, 'light reach'],
      ]),
    )
    .onValuesChange((v) => {
      aura = v
      const uniforms = glow.material.uniforms
      uniforms.uHalo.value = v.haze
      uniforms.uWide.value = v.hazeTightness
      uniforms.uCore.value = v.coreTightness
      spill.distance = v.reach
    })

  sheet
    .object('Searchlight', {
      color: colour('#cfe6ee'),
      angle: num(17.19, 2, 60, 'beam angle °'),
      softness: num(0.8, 0, 1),
      x: num(-13, -30, 30),
      y: num(11, -5, 30),
      z: num(11, -30, 30),
    })
    .onValuesChange((v) => {
      applyColor(spot.color, v.color)
      spot.angle = (v.angle * Math.PI) / 180
      spot.penumbra = v.softness
      spot.position.set(v.x, v.y, v.z)
    })
  sheet
    .object('Moonlight', {
      sky: colour('#7fa6b8'),
      ground: colour('#05070a'),
      power: num(0.35, 0, 4),
    })
    .onValuesChange((v) => {
      applyColor(moonlight.color, v.sky)
      applyColor(moonlight.groundColor, v.ground)
      moonlight.intensity = v.power
    })
  sheet
    .object('Environment', {
      intensity: num(0.5, 0, 3),
      turn: num(0, -180, 180),
    })
    .onValuesChange((v) => {
      scene.environmentIntensity = v.intensity
      scene.environmentRotation.y = (v.turn * Math.PI) / 180
    })

  sheet
    .object(
      'Stones / Scatter',
      numbers([
        ['count', 700, 0, 2000],
        ['path', 2.6, 0, 12, 'clear path'],
        ['spread', 26, 2, 60],
        ['size', 0.62, 0.05, 2, 'biggest stone'],
        ['hue', 0.55, 0, 1],
        ['saturation', 0.08, 0, 1],
        ['lightness', 0.1, 0, 0.8, 'darkest'],
        ['contrast', 0.16, 0, 0.8, 'light to dark'],
      ]),
    )
    .onValuesChange(scatterStones)
  sheet
    .object(
      'Pylons / Shape',
      numbers([
        ['sides', 6, 3, 24],
        ['top', 0.34, 0.05, 1.5, 'top radius'],
        ['base', 0.62, 0.05, 1.5, 'base radius'],
        ['layers', 64, 2, 128, 'bands'],
        ['bandContrast', 1, 0, 2.5],
      ]),
    )
    .onValuesChange(rebuildPylons)
  const look = addLook(sheet, {strength: 0.24, radius: 0.45, threshold: 1.1})

  return {
    scene,
    camera,
    look,
    onFrame(elapsed) {
      sky.material.uniforms.uTime.value = elapsed
      water.material.uniforms.uTime.value = elapsed
      water.material.uniforms.uGlow.value.copy(
        sky.material.uniforms.uHorizon.value,
      )
      const flicker = 0.5 + 0.5 * Math.sin(elapsed * 31) * Math.sin(elapsed * 7)
      spot.intensity = light.power * (1 - light.flicker * flicker)
      // Everything the seam lights takes its colour and power from its material.
      const {emissive, emissiveIntensity} = seam.material
      spill.color.copy(emissive)
      spill.intensity = emissiveIntensity * aura.spill
      glow.material.uniforms.uColor.value
        .copy(emissive)
        .multiplyScalar(emissiveIntensity * aura.aura)
    },
  }
}

/** The glow behind the slab: one direction and one tightness, sky and water alike. */
const horizonUniforms = () => ({
  uGlowPower: {value: 5},
  uGlowDir: {value: new Vector2(0, -1)},
})
const skyLook = () => ({
  uStarCut: {value: 0.93},
  uStarSize: {value: 0.16},
  uStarGrid: {value: 130},
  uTwinkle: {value: 0.3},
  uCloudScale: {value: 0.16},
  uCloudSpeed: {value: 0.0012},
  uCloudLow: {value: 0.42},
  uRise: {value: 0.62},
})
const waterLook = () => ({
  uRippleScale: {value: 1},
  uRippleSpeed: {value: 1},
  uSaltScale: {value: 1},
  uMirror: {value: 0.25},
  uBlur: {value: 0.0035},
  uCrust: {value: 0.7},
})

const worldVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

/** The night, drawn on the inside of a sphere with a `ShaderMaterial`. */
function createSky(noise) {
  const material = new ShaderMaterial({
    name: 'Night',
    side: BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: {value: new Color(0x010306)},
      uHorizon: {value: new Color(0x3b5058)},
      uHaze: {value: new Color(0x0a1216)},
      uCloud: {value: 0.55},
      uStars: {value: 0.8},
      uNoise: {value: noise},
      uTime: {value: 0},
      ...horizonUniforms(),
      ...skyLook(),
    },
    vertexShader: worldVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uHaze;
      uniform float uCloud;
      uniform float uStars;
      uniform sampler2D uNoise;
      uniform float uTime;
      uniform float uStarCut, uStarSize, uStarGrid, uTwinkle;
      uniform float uCloudScale, uCloudSpeed, uCloudLow, uRise;
      uniform float uGlowPower;
      uniform vec2 uGlowDir;
      varying vec3 vWorld;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec3 ray = normalize(vWorld);
        float up = max(ray.y, 0.0);
        // Brightest straight behind the slab, as if a city were below the horizon.
        float behind = pow(max(dot(normalize(ray.xz), uGlowDir), 0.0), uGlowPower);
        vec3 color = mix(uHorizon * (0.18 + behind), uZenith, pow(smoothstep(0.0, uRise, up), 0.5));

        vec2 drift = ray.xz / (up + 0.24) * uCloudScale + uTime * uCloudSpeed;
        float cloud = texture2D(uNoise, drift).r * 0.6 + texture2D(uNoise, drift * 2.3 + 0.4).r * 0.4;
        cloud = smoothstep(uCloudLow, 0.85, cloud) * smoothstep(0.02, 0.2, up);
        color += uHorizon * cloud * uCloud * (0.1 + behind * 0.6);

        vec2 grid = vec2(atan(ray.x, -ray.z), asin(ray.y)) * uStarGrid;
        vec2 cell = floor(grid);
        float seed = hash(cell);
        vec2 at = fract(grid) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.7;
        float twinkle = 1.0 - uTwinkle + uTwinkle * sin(uTime * (1.0 + seed * 3.0) + seed * 90.0);
        float star = step(uStarCut, seed) * smoothstep(uStarSize, 0.0, length(at)) * twinkle;
        color += star * uStars * (1.0 - cloud) * smoothstep(0.04, 0.3, up) * fract(seed * 77.0);

        color = mix(uHaze + uHorizon * behind * 0.6, color, smoothstep(0.0, 0.09, up));
        color += (hash(gl_FragCoord.xy) - 0.5) * 0.004;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
  const sky = new Mesh(new SphereGeometry(300, 64, 32), material)
  sky.name = 'Sky'
  return sky
}

/** A few centimetres of water: a mirror, broken up by ripples and by salt. */
function createWater(noise) {
  const water = new Reflector(new PlaneGeometry(400, 400), {
    textureWidth: 1024,
    textureHeight: 1024,
    clipBias: 0.001,
    shader: {
      name: 'Water',
      uniforms: {
        color: {value: null},
        tDiffuse: {value: null},
        textureMatrix: {value: null},
        uDepth: {value: new Color(0x04090b)},
        uSalt: {value: new Color(0x5c7076)},
        uHaze: {value: new Color(0x0a1216)},
        uGlow: {value: new Color()},
        uSaltAmount: {value: 0.32},
        uRipple: {value: 0.05},
        uFog: {value: 0.028},
        uNoise: {value: noise},
        uTime: {value: 0},
        ...horizonUniforms(),
        ...waterLook(),
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vMirror;
        varying vec3 vWorld;
        void main() {
          vMirror = textureMatrix * vec4(position, 1.0);
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D uNoise;
        uniform vec3 uDepth;
        uniform vec3 uSalt;
        uniform vec3 uHaze;
        uniform vec3 uGlow;
        uniform float uSaltAmount;
        uniform float uRipple;
        uniform float uFog;
        uniform float uTime;
        uniform float uRippleScale, uRippleSpeed, uSaltScale, uMirror, uBlur, uCrust;
        uniform float uGlowPower;
        uniform vec2 uGlowDir;
        varying vec4 vMirror;
        varying vec3 vWorld;
        void main() {
          vec2 p = vWorld.xz;
          float away = distance(cameraPosition, vWorld);
          float a = texture2D(uNoise, p * vec2(0.05, 0.14) * uRippleScale + uTime * 0.006 * uRippleSpeed).r;
          float b = texture2D(uNoise, p * vec2(0.11, 0.31) * uRippleScale - uTime * 0.008 * uRippleSpeed).r;
          vec2 ripple = vec2(a - b, a + b - 1.0) * uRipple;
          vec2 uv = vMirror.xy / vMirror.w;
          // Mostly up and down, the way reflections stretch on real water.
          vec3 mirror = vec3(0.0);
          for (int i = -3; i <= 3; i++) {
            mirror += texture2D(tDiffuse, uv + ripple * vec2(0.35, 1.0) + vec2(0.0, float(i) * uBlur)).rgb;
          }
          mirror /= 7.0;
          vec3 toEye = normalize(cameraPosition - vWorld);
          float fresnel = uMirror + (1.0 - uMirror) * pow(1.0 - toEye.y, 6.0);

          float crust = texture2D(uNoise, p * 0.035 * uSaltScale).r * 0.65 + texture2D(uNoise, p * 0.21 * uSaltScale).r * 0.35;
          crust = smoothstep(0.62 - uSaltAmount * 0.4, 0.8, crust);
          vec3 color = mix(uDepth, mirror, fresnel);
          color = mix(color, uSalt * 0.12 + mirror * 0.35, crust * uCrust);
          // Meets the sky in the same colour, so the horizon has no edge.
          float behind = pow(max(dot(normalize(vWorld.xz), uGlowDir), 0.0), uGlowPower);
          color = mix(uHaze + uGlow * behind * 0.6, color, exp(-pow(away * uFog * 0.75, 2.0)));
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }
      `,
    },
  })
  water.name = 'Water'
  water.rotation.x = -Math.PI / 2
  return water
}

function createSlab() {
  const slab = new Mesh(
    new BoxGeometry(2.5, 6.6, 0.55),
    new MeshPhysicalMaterial({
      name: 'Obsidian',
      color: 0x050607,
      roughness: 0.16,
      metalness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    }),
  )
  slab.name = 'Slab'
  slab.position.y = 3.15

  const seam = new Mesh(
    new BoxGeometry(0.035, 6.6, 0.02),
    new MeshStandardMaterial({
      name: 'Seam',
      color: 0x000000,
      emissive: 0xff4413,
      emissiveIntensity: 6,
    }),
  )
  seam.name = 'Seam'
  seam.position.set(0.42, 0, 0.28)

  // Light in the damp air round the seam.
  const glow = new Mesh(
    new PlaneGeometry(9, 12),
    new ShaderMaterial({
      name: 'Seam glow',
      uniforms: {
        uColor: {value: new Color()},
        uWide: {value: 1.5},
        uHalo: {value: 0.03},
        uCore: {value: 9},
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uWide, uHalo, uCore;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * vec2(9.0, 12.0);
          p.y -= clamp(p.y, -3.0, 3.0);
          float d = length(p);
          float edge = smoothstep(0.5, 0.25, abs(vUv.x - 0.5)) * smoothstep(0.5, 0.3, abs(vUv.y - 0.5));
          gl_FragColor = vec4(uColor * (exp(-d * uWide) * uHalo + exp(-d * uCore)) * edge, 1.0);
        }
      `,
    }),
  )
  glow.position.z = 0.05
  glow.raycast = () => {}
  seam.add(glow)
  slab.add(seam)
  return {slab, seam, glow}
}

/** Two pylons that share one material, with a texture made in code. */
function createPylons() {
  const bands = (layers, contrast) => {
    const data = new Uint8Array(layers * 4)
    for (let i = 0; i < layers; i++) {
      const base = 96 + ((i * 47) % 60) + ((i * 13) % 23)
      const shade = Math.max(
        0,
        Math.min(255, 136.5 + (base - 136.5) * contrast),
      )
      data.set([shade, shade, shade * 1.03, 255], i * 4)
    }
    const map = new DataTexture(data, 1, layers)
    map.colorSpace = SRGBColorSpace
    map.needsUpdate = true
    return map
  }
  const material = new MeshStandardMaterial({
    name: 'Basalt',
    color: 0x7d888c,
    map: bands(64, 1),
    roughness: 0.62,
    metalness: 0.1,
    flatShading: true,
  })
  const pylons = ['Left', 'Right'].map((side, i) => {
    const pylon = new Mesh(new CylinderGeometry(0.34, 0.62, 5, 6, 1), material)
    pylon.name = `Pylon ${side}`
    pylon.position.set(i ? 5.8 : -5.8, 2.2, -1.5)
    pylon.rotation.set(0, i ? 0.35 : 0.1, i ? 0.03 : -0.05)
    return pylon
  })
  let built = '6/0.34/0.62/64/1'
  return {
    pylons,
    rebuild({sides, top, base, layers, bandContrast}) {
      const key = [
        Math.round(sides),
        top,
        base,
        Math.round(layers),
        bandContrast,
      ].join('/')
      if (key === built) return
      built = key
      for (const pylon of pylons) {
        pylon.geometry.dispose()
        pylon.geometry = new CylinderGeometry(
          top,
          base,
          5,
          Math.round(sides),
          1,
        )
      }
      material.map.dispose()
      material.map = bands(Math.round(layers), bandContrast)
      material.needsUpdate = true
    },
  }
}

/** Loose rock, in one instanced mesh with a colour per stone. */
function createStones() {
  const most = 2000
  const stones = new InstancedMesh(
    new IcosahedronGeometry(1, 3),
    new MeshStandardMaterial({
      name: 'Stones',
      roughness: 0.55,
      flatShading: true,
    }),
    most,
  )
  stones.name = 'Stones'
  // Rough them up, all the corners of a point moving together.
  const position = stones.geometry.attributes.position
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const bump =
      1 +
      0.2 * Math.sin(x * 4 + y * 3) * Math.cos(z * 4 - x * 2) +
      0.07 * Math.sin(x * 11 - z * 9) * Math.cos(y * 13 + x * 5)
    position.setXYZ(i, x * bump, y * bump, z * bump)
  }
  stones.geometry.computeVertexNormals()

  const random = (i, salt) => {
    const value = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
    return value - Math.floor(value)
  }
  const dummy = new Object3D()
  const color = new Color()
  let built = ''
  return {
    stones,
    /** Each stone depends only on its own number, so more stones add to the rest. */
    layout(v) {
      const count = Math.round(v.count)
      const key = Object.values(v).join('/')
      if (key === built) return
      built = key
      stones.count = count
      for (let i = 0; i < count; i++) {
        // Two drifts, with a clear path up the middle to the slab.
        const side = i % 2 ? 1 : -1
        const z = 13 - random(i, 1) * 50
        const x = side * (v.path + random(i, 2) ** 2 * v.spread)
        const size = 0.05 + random(i, 3) ** 7 * v.size
        dummy.position.set(x, size * 0.1, z)
        dummy.rotation.set(random(i, 4) * 6, random(i, 5) * 6, random(i, 6) * 6)
        dummy.scale.set(size * 1.5, size * 0.72, size * 1.1)
        dummy.updateMatrix()
        stones.setMatrixAt(i, dummy.matrix)
        stones.setColorAt(
          i,
          color.setHSL(
            v.hue,
            v.saturation,
            v.lightness + random(i, 7) * v.contrast,
          ),
        )
      }
      stones.instanceMatrix.needsUpdate = true
      if (stones.instanceColor) stones.instanceColor.needsUpdate = true
    },
  }
}
