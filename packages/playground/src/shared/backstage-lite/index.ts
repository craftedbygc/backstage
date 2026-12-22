import {getProject, types} from '@unseenco/backstage/core-lite'
import studio from '@unseenco/backstage/studio-lite'
import {mountDemoShell} from '../../kit/demoShell'
import {css, markup} from './scene'
import savedState from './state.json'

/**
 * Backstage Lite: `core-lite` and `studio-lite`, for sites that only need
 * editable values. It has props, variants and the saved state, but no sequencer.
 */
studio.initialize({usePersistentStorage: false})

const project = getProject('Lite demo', {state: savedState})
const sheet = project.sheet('Ticket')
sheet.declareSequenceVariants(['default', 'compact'])

const shell = mountDemoShell({
  studio,
  sequencer: false,
  title: 'Backstage Lite',
  description:
    'Select <strong>Ticket</strong> and edit it. <strong>compact</strong> in the outline keeps its own values. On the right is the state you would save with your site.',
  frame: {width: 940, height: 640},
  css,
})
shell.frame.innerHTML = markup
const $ = (selector: string) =>
  shell.frame.querySelector<HTMLElement>(selector)!

const ticket = sheet.object('Ticket', {
  title: types.string('The Long Night'),
  paper: types.rgba({r: 0.92, g: 0.87, b: 0.8, a: 1}),
  corners: types.number(16, {range: [0, 60]}),
  tilt: types.number(-3, {range: [-20, 20]}),
  position: {
    x: types.number(16, {range: [0, 300]}),
    y: types.number(180, {range: [0, 400]}),
  },
})

ticket.onValuesChange((values, {variant}) => {
  const element = $('.ticket')
  element.dataset.variant = variant
  element.style.background = String(values.paper)
  element.style.borderRadius = `${values.corners}px`
  element.style.transform = `translate(${values.position.x}px, ${values.position.y}px) rotate(${values.tilt}deg)`
  $('.title').textContent = values.title
  showState()
})

/** The same JSON that Publish writes and `getProject(id, {state})` loads. */
function showState() {
  if (!project.isReady) return
  const state = studio.createContentOfSaveFile(project.address.projectId)
  $('.json').textContent = JSON.stringify(state, null, 2)
}
void project.ready.then(showState)
