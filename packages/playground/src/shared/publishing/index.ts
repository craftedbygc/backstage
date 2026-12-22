import {getProject, types} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {dragToMove} from '../../kit/dragProp'
import {mountDemoShell} from '../../kit/demoShell'
import {css, markup} from './scene'
import savedState from './state.json'

/**
 * Publishing through the Backstage dev server, and what Studio does when the
 * saved file and the browser disagree.
 *
 * The playground's Vite config runs `backstageDevServer()`, and
 * `backstage.config.json` maps this project to `./state.json`, so Publish
 * rewrites that file (revert it with git when you're done).
 *
 * `?newer` loads a copy of the file with a new revision, as if a teammate had
 * published since your last visit. Studio then asks which side to keep.
 */
const PROJECT_ID = 'Publishing demo'
const isNewer = new URLSearchParams(location.search).has('newer')

const state = isNewer
  ? {
      ...savedState,
      sheetsById: {
        Envelope: {
          staticOverrides: {
            byObject: {Stamp: {x: 60, y: 150, rotation: -12}},
          },
        },
      },
      revisionHistory: [`teammate-${Date.now().toString(36)}`],
    }
  : savedState

const project = getProject(PROJECT_ID, {state})
const stamp = project.sheet('Envelope').object('Stamp', {
  x: types.number(396, {range: [0, 470]}),
  y: types.number(28, {range: [0, 260]}),
  rotation: types.number(0, {range: [-45, 45]}),
  color: types.rgba({r: 0.91, g: 0.52, b: 0.44, a: 1}),
})

studio.initialize()

const shell = mountDemoShell({
  studio,
  title: 'Publishing',
  description: isNewer
    ? 'This load brought in a newer file. If you had unpublished changes, Studio asks whose to keep.'
    : !import.meta.env.DEV
    ? 'Publishing needs a dev server, so run this one locally with <code>yarn playground</code>. Loading a newer file works here too.'
    : 'Drag the stamp, then press <strong>Publish</strong> in the toolbar. Studio writes <code>state.json</code> in this demo’s folder.',
  css,
})
shell.frame.innerHTML = markup
const $ = (selector: string) =>
  shell.frame.querySelector<HTMLElement>(selector)!

const element = $('.stamp')
stamp.onValuesChange(({x, y, rotation, color}) => {
  element.style.transform = `translate(${x}px, ${y}px) rotate(${rotation}deg)`
  element.style.setProperty('--color', color.toString())
  // Studio's state settles just after the values do.
  setTimeout(showFile)
})
dragToMove({
  element,
  studio,
  object: stamp,
  get: () => stamp.value,
  pointer: stamp.props,
  scale: () => shell.scale,
})

/** The file Publish would write: only props that differ from their defaults. */
function showFile() {
  if (!project.isReady) return
  const {sheetsById} = studio.createContentOfSaveFile(PROJECT_ID)
  $('.file pre').textContent = JSON.stringify(sheetsById, null, 2)
}
void project.ready.then(showFile)

shell.addAction(
  isNewer ? 'Load the real file' : 'Load a teammate’s newer file',
  () => {
    location.search = isNewer ? '' : 'newer'
  },
)

// For poking at from the console.
Object.assign(window, {publishDemo: {studio, stamp}})
