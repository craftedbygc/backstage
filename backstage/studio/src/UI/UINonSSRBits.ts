import UIRoot from '@unseenco/backstage/studio/UIRoot/UIRoot'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React from 'react'
import PropRow from './PropRow'
import ReactDOM from 'react-dom/client'
import {getMounter} from '@unseenco/backstage/studio/utils/renderInPortalInContext'
import {withStyledShadow} from '@unseenco/backstage/studio/css'
import {refreshStudioTokenSheet} from '@unseenco/backstage/studio/styles/tokens'
import {registerPaneClasses} from '@unseenco/backstage/studio/styles/paneClasses'
import {adoptStudioStyles} from '@unseenco/backstage/studio/styles/styleRegistry'
import ExtensionToolbar from '@unseenco/backstage/studio/toolbars/ExtensionToolbar/ExtensionToolbar'

const StyledPropRow = withStyledShadow(PropRow)

const hostScrollEventTypes = [
  'wheel',
  'touchstart',
  'touchmove',
  'touchend',
  'touchcancel',
] as const

const stopPropagation = (event: Event) => event.stopPropagation()

export default class UINonSSRBits {
  readonly containerEl = document.createElement('div')
  private _renderTimeout: NodeJS.Timer | undefined = undefined
  private _documentBodyUIIsRenderedIn: HTMLElement | undefined = undefined
  readonly containerShadow: ShadowRoot & HTMLElement

  constructor() {
    // @todo we can't bootstrap Backstage.js (as in, to design Backstage.js using backstage), if we rely on IDed elements
    this.containerEl.id = 'backstagejs-studio-root'
    // Wheel and touch events inside Studio are Studio's own: the host page's
    // smooth-scroll library (Lenis, Locomotive, ScrollSmoother's normalizer…)
    // would otherwise scroll the page instead of the pane. Studio's events
    // bubble out of its shadow root to `window`, so stop them here. Nothing is
    // cancelled, and events over the page don't pass through this element.
    // Listeners in the capture phase still see them.
    for (const type of hostScrollEventTypes) {
      this.containerEl.addEventListener(type, stopPropagation, {passive: true})
    }

    this.containerEl.style.cssText = `
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      pointer-events: none;
      z-index: 100;
    `

    const createShadowRoot = (): ShadowRoot & HTMLElement => {
      return this.containerEl.attachShadow({
        mode: 'open',
        // To see why I had to cast this value to HTMLElement, take a look at its
        // references of this prop. There are a few functions that actually work
        // with a ShadowRoot but are typed to accept HTMLElement
      }) as $IntentionalAny
    }

    this.containerShadow = createShadowRoot()

    // Adopt Studio's sheets before React renders anything into the root, so
    // no element is ever styled (or forced to compute a style) without them:
    // a button that computes its UA `buttonface` background first fades from
    // it to transparent once the sheets arrive. `ProvideStyles` adopts too;
    // the root keeps both, and this one is never released (the root lives as
    // long as the page).
    refreshStudioTokenSheet()
    registerPaneClasses()
    adoptStudioStyles(this.containerShadow)
  }

  render() {
    const renderCallback = () => {
      if (!document.body) {
        this._renderTimeout = setTimeout(renderCallback, 5)
        return
      }
      this._renderTimeout = undefined
      this._documentBodyUIIsRenderedIn = document.body
      this._documentBodyUIIsRenderedIn.appendChild(this.containerEl)
      ReactDOM.createRoot(this.containerShadow).render(
        React.createElement(UIRoot, {containerShadow: this.containerShadow}),
      )
    }
    this._renderTimeout = setTimeout(renderCallback, 10)
  }

  renderToolset(toolsetId: string, htmlNode: HTMLElement) {
    const s = getMounter()

    s.mountOrRender(
      withStyledShadow(ExtensionToolbar),
      {toolbarId: toolsetId},
      htmlNode,
    )

    return s.unmount
  }

  renderProp(pointer: Pointer<$IntentionalAny>, htmlNode: HTMLElement) {
    const s = getMounter()
    s.mountOrRender(StyledPropRow, {pointer}, htmlNode)
    return s.unmount
  }
}
