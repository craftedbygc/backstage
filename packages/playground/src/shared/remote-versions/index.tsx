import React, {useEffect, useRef} from 'react'
import ReactDOM from 'react-dom/client'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {getProject, types} from '@unseenco/backstage'
import state from './state.json'

/**
 * Remote versions against the playground's in-memory versions server
 * (`devEnv/versionsServerPlugin.ts`, mounted at `/__versions/v1`).
 *
 * Studio runs in `remote` mode here, as it would on a deployed review site.
 * Press Save version or Versions: Studio asks for the site's access key.
 * Paste the demo key shown on the page, or open the "with key" link, which
 * passes it as `?gui=…` (Studio stores it and strips it from the URL).
 * Add `?mode=dev` to see the dev-mode UI. In dev mode, Merge… → Apply & save
 * to project writes `./state.json` through the dev server (revert it with git).
 */

// The playground's demo key. A real app never puts a key in its code.
const DEMO_KEY = 'bs_site_playground_demokeydemokeydemokeydemokey0000'

const project = getProject('Remote versions demo', {state})
const sheet = project.sheet('Scene')
const box = sheet.object('Box', {
  x: types.number(0, {range: [0, 800]}),
  y: types.number(0, {range: [0, 600]}),
  color: types.rgba({r: 0.75, g: 0.15, b: 0.83, a: 1}),
})

const mode =
  new URLSearchParams(location.search).get('mode') === 'dev' ? 'dev' : 'remote'

studio.initialize({
  remoteVersions: {
    mode,
    provider: httpVersionsProvider({
      endpoint: `${location.origin}/__versions/v1`,
      site: 'playground',
    }),
  },
})

// For poking at from the console.
Object.assign(window, {remoteVersionsDemo: {studio, box}})

const Scene: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(
    () =>
      box.onValuesChange(({x, y, color}) => {
        if (!ref.current) return
        ref.current.style.transform = `translate(${x}px, ${y}px)`
        ref.current.style.background = color.toString()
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
      <div
        style={{
          position: 'absolute',
          left: 24,
          bottom: 24,
          maxWidth: 480,
          fontSize: 13,
          lineHeight: 1.5,
          opacity: 0.8,
        }}
      >
        <p>
          Studio is in <strong>{mode}</strong> mode. Move the box, then press
          Save version in the toolbar. Versions lists what's been saved.
        </p>
        <p>
          Demo access key: <code>{DEMO_KEY}</code>
          <br />
          Or open this page <a href={`?gui=${DEMO_KEY}`}>with the key</a>.
        </p>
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
        }}
      />
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Scene />)
