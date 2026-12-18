import React, {useEffect, useRef} from 'react'
import ReactDOM from 'react-dom/client'
import studio from '@unseenco/backstage/studio'
import {getProject, types} from '@unseenco/backstage'

/**
 * Triggers the Studio's state-conflict dialog.
 *
 * Every page load passes a "saved" (on-disk) state with a brand new revision
 * id, as if a new export had been committed since the last visit. On the first
 * visit there is no browser state yet, so the saved state loads silently. On
 * every reload after that, the browser state is not based on the new saved
 * revision, so the Studio asks whether to keep the browser's changes or use
 * the saved ones.
 *
 * Saved state: the box sits at x = 240, y = 120 with rotation 15. Drag it
 * somewhere else in the Studio, reload, then pick an option to see which
 * state wins.
 */

const savedState = {
  sheetsById: {
    Scene: {
      staticOverrides: {
        byObject: {
          Box: {x: 240, y: 120, rotation: 15},
        },
      },
    },
  },
  definitionVersion: '0.4.0',
  revisionHistory: [`saved-${Date.now().toString(36)}`],
}

const project = getProject('State conflict demo', {state: savedState})
const sheet = project.sheet('Scene')
const box = sheet.object('Box', {
  x: types.number(0, {range: [0, 800]}),
  y: types.number(0, {range: [0, 600]}),
  rotation: types.number(0, {range: [-180, 180]}),
})

studio.initialize()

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
      <div style={{position: 'absolute', left: 24, bottom: 24, maxWidth: 420}}>
        <p style={{fontSize: 13, lineHeight: 1.5, opacity: 0.8}}>
          Change the box in the Studio, then reload. Each load brings in a new
          saved state (x 240, y 120, rotation 15), so the browser&apos;s changes
          conflict with it.
        </p>
        <button
          style={{marginTop: 12, padding: '6px 12px', cursor: 'pointer'}}
          onClick={() => window.location.reload()}
        >
          Reload to trigger conflict
        </button>
      </div>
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
