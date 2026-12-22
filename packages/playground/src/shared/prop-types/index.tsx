import React from 'react'
import {createRoot} from 'react-dom/client'
import {getProject} from '@unseenco/backstage'
import studio, {httpVersionsProvider} from '@unseenco/backstage/studio'
import {demoStudio} from '../../kit/demoStudio'
import {mountDemoShell} from '../../kit/demoShell'
import {addPlayback} from '../../kit/playback'
import {addPage} from './page'
import {Cards} from './Cards'
import {css} from './css'
import state from './state.json'

/**
 * Every prop type on DOM elements, in a React app. Cards are selected and
 * dragged on the page through {@link IStudio.selection | studio.selection} and
 * `studio.scrub()`.
 *
 * Saved state comes from `state.json`, so Studio can mark what differs from it.
 */
studio.initialize(demoStudio('Prop types', httpVersionsProvider))

const project = getProject('Prop types', {
  state,
  // `types.image` values are file names, looked up here (src/public/art).
  assets: {baseUrl: `${import.meta.env.BASE_URL}art`},
})

const shell = mountDemoShell({
  studio,
  title: 'Prop types',
  description:
    'Click a card to see its props in Details, or drag it around. Try <strong>finish</strong> and <strong>layout</strong>. The light belongs to the sheet: select <strong>Table</strong>.',
  backdrop: '<div class="page-fill"></div><div class="table-light"></div>',
  markup: '<h1 class="heading"></h1>',
  breakout: 0,
  css,
})
const {element, scale} = shell.addFrame(1020, 440)

void project.ready.then(() => {
  createRoot(element).render(
    <Cards project={project} shell={shell} scale={scale} />,
  )
  const sheet = project.sheet('Table')
  addPage(shell, sheet)
  void addPlayback(shell, sheet)
})
