import {Canvas} from '@react-three/fiber'
import {getProject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {BackstageDevtools} from '@unseenco/backstage/threejs/r3f'
import React from 'react'
import {createRoot} from 'react-dom/client'
import {NeutralToneMapping} from 'three'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {addGrade} from '../../kit/props'
import {Pebbles} from './Pebbles'
import state from './state.json'

/**
 * Backstage in React Three Fiber. Components register what they render with
 * `useAutoAdd()`, and `<BackstageDevtools />` is all the extension needs: R3F
 * still renders the scene itself. In an app it goes behind
 * `import.meta.env.DEV`; the playground always shows Studio.
 */
studio.initialize(demoStudio('React Three Fiber', httpVersionsProvider))

const project = getProject('React Three Fiber', {state})
const shell = mountDemoShell({
  studio,
  title: 'React Three Fiber',
  description:
    'Each pebble is a component that registers its own mesh. Turn on <strong>orbit mode</strong> in the toolbar and move one with the gizmo.',
  backdrop: '<div id="root" style="position:absolute;inset:0"></div>',
  breakout: 0.3,
})

void project.ready.then(() => {
  const sheet = project.sheet('Scene')
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <Canvas
        shadows="percentage"
        // Draws only when a value changes. Backstage asks for those frames.
        frameloop="demand"
        gl={{toneMapping: NeutralToneMapping}}
        camera={{fov: 22, position: [0, 2.6, 13], near: 0.1, far: 100}}
        onCreated={({camera}) => camera.lookAt(0, 1.45, 0)}
      >
        <BackstageDevtools name="Pebbles" />
        <Pebbles sheet={sheet} shell={shell} />
      </Canvas>
    </React.StrictMode>,
  )
  addGrade(shell, sheet)
  void addPlayback(shell, sheet)
})
