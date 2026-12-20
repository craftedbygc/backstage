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

// More objects, some in outline folders (`Folder / Name`), so merges have
// several objects, sheets and colours to compare.
const card = (name: string, x: number, color: [number, number, number]) =>
  sheet.object(`Cards / ${name}`, {
    x: types.number(x, {range: [0, 1000]}),
    y: types.number(320, {range: [0, 600]}),
    rotation: types.number(0, {range: [-180, 180]}),
    opacity: types.number(1, {range: [0, 1]}),
    color: types.rgba({r: color[0], g: color[1], b: color[2], a: 1}),
  })
const cards = [
  card('Card A', 360, [0.2, 0.55, 0.95]),
  card('Card B', 480, [0.95, 0.6, 0.2]),
  card('Card C', 600, [0.3, 0.8, 0.45]),
]
const title = sheet.object('Hero / Title', {
  text: types.string('Remote versions'),
  x: types.number(360, {range: [0, 1000]}),
  y: types.number(120, {range: [0, 600]}),
  size: types.number(40, {range: [8, 120]}),
  color: types.rgba({r: 1, g: 1, b: 1, a: 1}),
})
const badge = sheet.object('Hero / Details / Badge', {
  text: types.string('Draft'),
  x: types.number(360, {range: [0, 1000]}),
  y: types.number(200, {range: [0, 600]}),
  scale: types.number(1, {range: [0.2, 3]}),
  visible: types.boolean(true),
  color: types.rgba({r: 0.95, g: 0.3, b: 0.4, a: 1}),
})
const overlay = project.sheet('Overlay').object('Vignette', {
  opacity: types.number(0.3, {range: [0, 1]}),
  color: types.rgba({r: 0, g: 0, b: 0, a: 1}),
})

const mode =
  new URLSearchParams(location.search).get('mode') === 'dev' ? 'dev' : 'remote'

// The in-memory server the playground mounts, unless
// VITE_BACKSTAGE_VERSIONS_ENDPOINT points elsewhere (e.g. the Cloudflare Worker,
// locally under `wrangler dev`: http://127.0.0.1:8787/v1). Set
// VITE_BACKSTAGE_VERSIONS_SITE to the site id on that server.
const externalEndpoint: string | undefined =
  import.meta.env.VITE_BACKSTAGE_VERSIONS_ENDPOINT || undefined
const endpoint = externalEndpoint ?? `${location.origin}/__versions/v1`
const site: string =
  import.meta.env.VITE_BACKSTAGE_VERSIONS_SITE || 'playground'

studio.initialize({
  remoteVersions: {
    mode,
    provider: httpVersionsProvider({
      endpoint,
      site,
    }),
  },
})

// For poking at from the console.
Object.assign(window, {remoteVersionsDemo: {studio, box}})

const Scene: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null)

  const cardRefs = useRef<Array<HTMLDivElement | null>>([])
  const titleRef = useRef<HTMLDivElement>(null)
  const badgeRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const unsubs = [
      box.onValuesChange(({x, y, color}) => {
        if (!ref.current) return
        ref.current.style.transform = `translate(${x}px, ${y}px)`
        ref.current.style.background = color.toString()
      }),
      ...cards.map((c, i) =>
        c.onValuesChange(({x, y, rotation, opacity, color}) => {
          const el = cardRefs.current[i]
          if (!el) return
          el.style.transform = `translate(${x}px, ${y}px) rotate(${rotation}deg)`
          el.style.opacity = String(opacity)
          el.style.background = color.toString()
        }),
      ),
      title.onValuesChange(({text, x, y, size, color}) => {
        const el = titleRef.current
        if (!el) return
        el.textContent = text
        el.style.transform = `translate(${x}px, ${y}px)`
        el.style.fontSize = `${size}px`
        el.style.color = color.toString()
      }),
      badge.onValuesChange(({text, x, y, scale, visible, color}) => {
        const el = badgeRef.current
        if (!el) return
        el.textContent = text
        el.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
        el.style.display = visible ? 'block' : 'none'
        el.style.background = color.toString()
      }),
      overlay.onValuesChange(({opacity, color}) => {
        const el = overlayRef.current
        if (!el) return
        el.style.opacity = String(opacity)
        el.style.background = `radial-gradient(transparent 40%, ${color.toString()})`
      }),
    ]
    return () => unsubs.forEach((u) => u())
  }, [])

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
        {externalEndpoint ? (
          <p>
            Versions server: <code>{endpoint}</code>, site <code>{site}</code>.
            Enter that site's access key when Studio asks.
          </p>
        ) : (
          <p>
            Demo access key: <code>{DEMO_KEY}</code>
            <br />
            Or open this page <a href={`?gui=${DEMO_KEY}`}>with the key</a>.
          </p>
        )}
      </div>
      <div
        ref={overlayRef}
        style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}
      />
      <div
        ref={titleRef}
        style={{position: 'absolute', left: 0, top: 0, fontWeight: 700}}
      />
      <div
        ref={badgeRef}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          padding: '4px 10px',
          borderRadius: 999,
          fontSize: 13,
          transformOrigin: 'left center',
        }}
      />
      {cards.map((c, i) => (
        <div
          key={c.address.objectKey}
          ref={(el) => {
            cardRefs.current[i] = el
          }}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 100,
            height: 140,
            borderRadius: 10,
          }}
        />
      ))}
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
