import React from 'react'
import {createRoot} from 'react-dom/client'
import {getProject} from '@unseenco/backstage'
import studio from '@unseenco/backstage/studio'
import {mountDemoShell} from '../../kit/demoShell'
import {Foyer} from './Foyer'
import {css} from './css'
import state from './state.json'

/**
 * Every prop type on DOM elements, in a React app. Posters are selected and
 * dragged on the page through {@link IStudio.selection | studio.selection} and
 * `studio.scrub()`.
 *
 * Saved state comes from `state.json`, so Studio can mark what differs from it.
 */
studio.initialize()

const project = getProject('Prop types demo', {
  state,
  // `types.image` values are file names, looked up here (src/public/posters).
  assets: {baseUrl: `${import.meta.env.BASE_URL}posters`},
})

const shell = mountDemoShell({
  studio,
  title: 'Prop types',
  description:
    'Click a poster to see its props in Details, or drag it around. The wall and lamp belong to the sheet: select <strong>Foyer</strong> in the outline.',
  css,
})

void project.ready.then(() => {
  createRoot(shell.frame).render(<Foyer project={project} shell={shell} />)
})
