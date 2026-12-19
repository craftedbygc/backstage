import React from 'react'
import {createRoot} from 'react-dom/client'
import {Gallery} from './Gallery'

/**
 * A gallery of Studio's UI primitives in every state, with a live token panel.
 * Studio itself is not initialised; the primitives render in a shadow root with
 * Studio's sheets adopted (see `GalleryShadow`), so no Studio CSS lands in the
 * page's own stylesheets.
 */
document.body.style.margin = '0'
document.body.style.background = '#09090a'

createRoot(document.getElementById('root')!).render(<Gallery />)
