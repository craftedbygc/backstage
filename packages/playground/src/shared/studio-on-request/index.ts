import {getProject} from '@unseenco/backstage'
import {isStudioRequested} from '@unseenco/backstage/studio-requested'
import {mountDemoShell} from '../../kit/demoShell'
import {demoStudio} from '../../kit/demoStudio'
import {addPlayback} from '../../kit/playback'
import {
  addGrade,
  applyText,
  colour,
  num,
  setVars,
  textProps,
} from '../../kit/props'
import {backdrop, css, markup} from './scene'
import state from './state.json'

/**
 * A page that ships without Studio and downloads it when the URL asks.
 *
 * `?backstage` loads it and `?backstage=0` stops it. In between, the browser
 * tab remembers, so a reload without the param still has Studio. A real site
 * would write `import.meta.env.DEV || isStudioRequested()`.
 */
const PROJECT_ID = 'Studio on request'

async function loadStudio() {
  const {default: studio, httpVersionsProvider} =
    await import('@unseenco/backstage/studio')
  studio.initialize(demoStudio(PROJECT_ID, httpVersionsProvider))
  return studio
}
// Before `getProject()`, so the project starts with Studio attached.
const studio = isStudioRequested() ? await loadStudio() : undefined

const project = getProject(PROJECT_ID, {state})
const sheet = project.sheet('Late opening')

const shell = mountDemoShell({
  studio,
  title: 'Studio on request',
  description: studio
    ? 'This tab asked for Studio, so the page downloaded it. Reload without <code>?backstage</code> and it is still here.'
    : 'What a visitor gets: the animation, and no Studio code. <code>?backstage</code> in the URL downloads it.',
  backdrop,
  markup,
  css,
})
const $ = (selector: string) => shell.root.querySelector<HTMLElement>(selector)!

const headline = sheet.object('Headline', {
  ...textProps({
    text: 'Knock\ntwice.',
    color: '#f4ead8',
    weight: 500,
    leading: 0.92,
    tracking: -0.055,
  }),
})
headline.onValuesChange((v) => applyText($('.copy h2'), v))

const copy = sheet.object('Copy', {
  ...textProps({
    text: 'The Annexe opens after hours for those who ask. Thursdays, ten until late.',
    color: '#f4ead8',
    alpha: 0.72,
    weight: 400,
    leading: 1.45,
  }),
})
copy.onValuesChange((v) => applyText($('.copy p'), v))

const door = sheet.object('Door', {
  open: num(64, 0, 110, 'open °'),
  color: colour('#1d2540'),
})
door.onValuesChange((v) => {
  setVars($('.room'), {'--open': v.open, '--door': v.color})
})

const light = sheet.object('Light', {
  power: num(1, 0, 1),
  color: colour('#ffb35c'),
  slant: num(38, -70, 70, 'slant °'),
})
light.onValuesChange((v) => {
  setVars($('.room'), {
    '--power': v.power,
    '--light': v.color,
    '--slant': `${v.slant}deg`,
  })
})

const wall = sheet.object('Wall', {color: colour('#141a30')})
wall.onValuesChange((v) => setVars($('.room'), {'--wall': v.color}))

addGrade(shell, sheet)
void addPlayback(shell, sheet, {still: 3})

shell.addAction(studio ? 'Leave without Studio' : 'Open with Studio', () => {
  location.search = studio ? 'backstage=0' : 'backstage'
})
