import {useFrame, useThree} from '@react-three/fiber'
import type {ThreeElements} from '@react-three/fiber'
import type {ISheet} from '@unseenco/backstage'
import {useAutoAdd, useAutoAddObjects} from '@unseenco/backstage/threejs/r3f'
import React, {useEffect, useMemo, useRef} from 'react'
import type {Group, Mesh, PerspectiveCamera, WebGLRenderer} from 'three'
import type {DemoShell} from '../../kit/demoShell'
import {frameFreeArea} from '../../kit/safeAreaCamera'
import {createSoftboxEnvironment} from '../../kit/softboxEnvironment'

type PebbleProps = {
  sheet: ISheet
  name: string
  color: string
  roughness: number
  size: [number, number, number]
} & Pick<ThreeElements['mesh'], 'position' | 'rotation'>

/** One object: a ref, and a hook that registers it while it is mounted. */
function Pebble({sheet, name, color, roughness, size, ...props}: PebbleProps) {
  const ref = useRef<Mesh>(null)
  useAutoAdd(ref, sheet, {objectKey: `Pebbles / ${name}`})
  return (
    <mesh ref={ref} name={name} castShadow receiveShadow {...props}>
      <sphereGeometry args={[1, 96, 64]} />
      <meshPhysicalMaterial
        name={name}
        color={color}
        roughness={roughness}
        clearcoat={0.4}
        clearcoatRoughness={0.3}
      />
      <Squash size={size} mesh={ref} />
    </mesh>
  )
}

/** Shapes the sphere itself, so the pebble's `scale` starts at 1. */
function Squash({
  size: [x, y, z],
  mesh,
}: {
  size: [number, number, number]
  mesh: React.RefObject<Mesh | null>
}) {
  useEffect(() => {
    const geometry = mesh.current!.geometry
    geometry.scale(x, y, z)
    return () => void geometry.scale(1 / x, 1 / y, 1 / z)
  }, [mesh, x, y, z])
  return null
}

/** A whole subtree with one hook, the way a loaded model would be. */
function Lights({sheet}: {sheet: ISheet}) {
  const ref = useRef<Group>(null)
  useAutoAddObjects(ref, sheet, {includeRoot: false, namespace: 'Lights / '})
  return (
    <group ref={ref}>
      <directionalLight
        name="Sun"
        color="#fff0dc"
        intensity={2.6}
        position={[-5, 8, 5]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={5}
        shadow-normalBias={0.03}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <hemisphereLight name="Sky" args={['#dfe9ff', '#b98f6a', 1.5]} />
    </group>
  )
}

export function Pebbles({sheet, shell}: {sheet: ISheet; shell: DemoShell}) {
  const {gl, scene, camera} = useThree()
  useAutoAdd(camera, sheet, {objectKey: 'Camera'})

  const environment = useMemo(
    () =>
      createSoftboxEnvironment(gl as WebGLRenderer, {
        room: '#8f8a80',
        panels: [
          {position: [-8, 6, 3], size: [6, 8], power: 4},
          {position: [8, 3, 2], size: [1.5, 10], power: 5},
        ],
      }),
    [gl],
  )
  useEffect(() => {
    scene.environment = environment
    scene.environmentIntensity = 0.45
    return () => environment.dispose()
  }, [scene, environment])

  useFrame(() =>
    frameFreeArea(shell, camera as PerspectiveCamera, gl.domElement, 1.5),
  )

  return (
    <>
      <color attach="background" args={['#cfd8cf']} />
      <Lights sheet={sheet} />
      <Pebble
        sheet={sheet}
        name="Moss"
        color="#2f5d4c"
        roughness={0.55}
        size={[1.75, 0.62, 1.45]}
        position={[0, 0.62, 0]}
      />
      <Pebble
        sheet={sheet}
        name="Clay"
        color="#e2653a"
        roughness={0.4}
        size={[1.18, 0.55, 1.02]}
        position={[-0.22, 1.72, 0.05]}
        rotation={[0, 0.3, 0.06]}
      />
      <Pebble
        sheet={sheet}
        name="Butter"
        color="#f3c45b"
        roughness={0.3}
        size={[0.72, 0.5, 0.66]}
        position={[0.08, 2.72, 0]}
        rotation={[0, 0, -0.08]}
      />
      <Pebble
        sheet={sheet}
        name="Ink"
        color="#20242c"
        roughness={0.22}
        size={[0.38, 0.36, 0.38]}
        position={[2.35, 0.36, 0.95]}
      />
      <mesh name="Ground" rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[60, 96]} />
        <meshStandardMaterial name="Ground" color="#cfd8cf" roughness={0.95} />
      </mesh>
      <fog attach="fog" args={['#cfd8cf', 16, 42]} />
    </>
  )
}
