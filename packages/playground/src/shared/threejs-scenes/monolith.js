import {types} from '@unseenco/backstage'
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
  scene.add(new HemisphereLight(0x7fa6b8, 0x05070a, 0.35))

  const camera = new PerspectiveCamera(30, 1, 0.1, 400)
  camera.name = 'Camera'
  camera.position.set(0, 1.5, 21)
  camera.lookAt(0, 2.7, 0)

  const noise = await new TextureLoader().loadAsync(noiseTextureUrl)
  noise.wrapS = noise.wrapT = RepeatWrapping

  const sky = createSky(noise)
  const water = createWater(noise)
  const stones = createStones()
  const {slab, seam, glow} = createSlab()
  const [pylonLeft, pylonRight] = createPylons()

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

  // Sheet props belong to the scene as a whole.
  sheet
    .props({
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

  return {
    scene,
    camera,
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
      spill.intensity = emissiveIntensity * 6
      glow.material.uniforms.uColor.value
        .copy(emissive)
        .multiplyScalar(emissiveIntensity * 0.075)
    },
  }
}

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
      varying vec3 vWorld;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec3 ray = normalize(vWorld);
        float up = max(ray.y, 0.0);
        // Brightest straight behind the slab, as if a city were below the horizon.
        float behind = pow(max(dot(normalize(ray.xz), vec2(0.0, -1.0)), 0.0), 5.0);
        vec3 color = mix(uHorizon * (0.18 + behind), uZenith, pow(smoothstep(0.0, 0.62, up), 0.5));

        vec2 drift = ray.xz / (up + 0.24) * 0.16 + uTime * 0.0012;
        float cloud = texture2D(uNoise, drift).r * 0.6 + texture2D(uNoise, drift * 2.3 + 0.4).r * 0.4;
        cloud = smoothstep(0.42, 0.85, cloud) * smoothstep(0.02, 0.2, up);
        color += uHorizon * cloud * uCloud * (0.1 + behind * 0.6);

        vec2 grid = vec2(atan(ray.x, -ray.z), asin(ray.y)) * 130.0;
        vec2 cell = floor(grid);
        float seed = hash(cell);
        vec2 at = fract(grid) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.7;
        float twinkle = 0.7 + 0.3 * sin(uTime * (1.0 + seed * 3.0) + seed * 90.0);
        float star = step(0.93, seed) * smoothstep(0.16, 0.0, length(at)) * twinkle;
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
        varying vec4 vMirror;
        varying vec3 vWorld;
        void main() {
          vec2 p = vWorld.xz;
          float away = distance(cameraPosition, vWorld);
          float a = texture2D(uNoise, p * vec2(0.05, 0.14) + uTime * 0.006).r;
          float b = texture2D(uNoise, p * vec2(0.11, 0.31) - uTime * 0.008).r;
          vec2 ripple = vec2(a - b, a + b - 1.0) * uRipple;
          vec2 uv = vMirror.xy / vMirror.w;
          // Mostly up and down, the way reflections stretch on real water.
          vec3 mirror = vec3(0.0);
          for (int i = -3; i <= 3; i++) {
            mirror += texture2D(tDiffuse, uv + ripple * vec2(0.35, 1.0) + vec2(0.0, float(i) * 0.0035)).rgb;
          }
          mirror /= 7.0;
          vec3 toEye = normalize(cameraPosition - vWorld);
          float fresnel = 0.25 + 0.75 * pow(1.0 - toEye.y, 6.0);

          float crust = texture2D(uNoise, p * 0.035).r * 0.65 + texture2D(uNoise, p * 0.21).r * 0.35;
          crust = smoothstep(0.62 - uSaltAmount * 0.4, 0.8, crust);
          vec3 color = mix(uDepth, mirror, fresnel);
          color = mix(color, uSalt * 0.12 + mirror * 0.35, crust * 0.7);
          // Meets the sky in the same colour, so the horizon has no edge.
          float behind = pow(max(dot(normalize(vWorld.xz), vec2(0.0, -1.0)), 0.0), 5.0);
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
      uniforms: {uColor: {value: new Color()}},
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
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * vec2(9.0, 12.0);
          p.y -= clamp(p.y, -3.0, 3.0);
          float d = length(p);
          float edge = smoothstep(0.5, 0.25, abs(vUv.x - 0.5)) * smoothstep(0.5, 0.3, abs(vUv.y - 0.5));
          gl_FragColor = vec4(uColor * (exp(-d * 1.5) * 0.03 + exp(-d * 9.0)) * edge, 1.0);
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

/** Two six-sided pylons that share one material, with a texture made in code. */
function createPylons() {
  const layers = 64
  const data = new Uint8Array(layers * 4)
  for (let i = 0; i < layers; i++) {
    const shade = 96 + ((i * 47) % 60) + ((i * 13) % 23)
    data.set([shade, shade, shade * 1.03, 255], i * 4)
  }
  const map = new DataTexture(data, 1, layers)
  map.colorSpace = SRGBColorSpace
  map.needsUpdate = true
  const material = new MeshStandardMaterial({
    name: 'Basalt',
    color: 0x7d888c,
    map,
    roughness: 0.62,
    metalness: 0.1,
    flatShading: true,
  })
  return ['Left', 'Right'].map((side, i) => {
    const pylon = new Mesh(new CylinderGeometry(0.34, 0.62, 5, 6, 1), material)
    pylon.name = `Pylon ${side}`
    pylon.position.set(i ? 5.8 : -5.8, 2.2, -1.5)
    pylon.rotation.set(0, i ? 0.35 : 0.1, i ? 0.03 : -0.05)
    return pylon
  })
}

/** Loose rock, in one instanced mesh with a colour per stone. */
function createStones() {
  const count = 700
  const stones = new InstancedMesh(
    new IcosahedronGeometry(1, 3),
    new MeshStandardMaterial({
      name: 'Stones',
      roughness: 0.55,
      flatShading: true,
    }),
    count,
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
  for (let i = 0; i < count; i++) {
    // Two drifts, with a clear path up the middle to the slab.
    const side = i % 2 ? 1 : -1
    const z = 13 - random(i, 1) * 50
    const x = side * (2.6 + random(i, 2) ** 2 * 26)
    const size = 0.05 + random(i, 3) ** 7 * 0.62
    dummy.position.set(x, size * 0.1, z)
    dummy.rotation.set(random(i, 4) * 6, random(i, 5) * 6, random(i, 6) * 6)
    dummy.scale.set(size * 1.5, size * 0.72, size * 1.1)
    dummy.updateMatrix()
    stones.setMatrixAt(i, dummy.matrix)
    stones.setColorAt(i, color.setHSL(0.55, 0.08, 0.1 + random(i, 7) * 0.16))
  }
  return stones
}
