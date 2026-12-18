import React, {useEffect, useRef} from 'react'
import ReactDOM from 'react-dom/client'
import studio from '@unseenco/backstage/studio'
import {getProject, types} from '@unseenco/backstage'
import state from './state.json'

/**
 * Publish through the Backstage dev server.
 *
 * The playground's Vite config runs `backstageDevServer()`, and
 * `packages/playground/backstage.config.json` maps this project to
 * `./state.json`. Move the box in the Studio, then press Publish in the
 * toolbar (or "Save … to project" in Project details): the file is rewritten
 * and the unsaved-changes dots clear.
 *
 * Revert `state.json` with git when you're done.
 */

const project = getProject('Dev server demo', {state})
const sheet = project.sheet('Scene')
const box = sheet.object('Box', {
  x: types.number(0, {range: [0, 800]}),
  y: types.number(0, {range: [0, 600]}),
  rotation: types.number(0, {range: [-180, 180]}),
})

studio.initialize()

// For poking at from the console.
Object.assign(window, {devServerDemo: {studio, box}})

const Scene: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(
    () =>
      box.onValuesChange(({x, y, rotation}) => {
        if (!ref.current) return
        ref.current.style.transform = `translate(${x}px, ${y}px) rotate(${rotation}deg)`
      }),
    [],
  )

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: '#171717',
        color: 'white',
        fontFamily: 'sans-serif',
        padding: 24,
      }}
    >
      <p
        style={{
          position: 'absolute',
          left: 24,
          bottom: 24,
          maxWidth: 420,
          fontSize: 13,
          lineHeight: 1.5,
          opacity: 0.8,
        }}
      >
        Move the box in the Studio, then press Publish in the toolbar. The state
        is written to <code>src/shared/dev-server-publish/state.json</code>.
      </p>
      <div
        ref={ref}
        style={{
          position: 'absolute',
          left: 24,
          top: 160,
          width: 80,
          height: 80,
          borderRadius: 8,
          background: '#c026d3',
        }}
      />
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Scene />)
