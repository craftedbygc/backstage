import React from 'react'
import ReactDom from 'react-dom/client'
import {homeCss} from './home/homeStyles'
import {PlaygroundPage} from './home/PlaygroundPage'
import {addCss, kitCss} from './kit/kitCss'

addCss(kitCss + homeCss)

ReactDom.createRoot(document.getElementById('root')!).render(
  <PlaygroundPage demos={__PLAYGROUND_DEMOS__} />,
)
