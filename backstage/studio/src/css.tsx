import React, {useLayoutEffect, useState} from 'react'
import ReactDOM from 'react-dom'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import useRefAndState from './utils/useRefAndState'
import {insideStudioAttr, refreshStudioTokenSheet} from './styles/tokens'
import {adoptStudioStyles, registerStudioStyles} from './styles/styleRegistry'
import {ProvideStudioPortalContainer} from './uiComponents/studioPortal'
import {TooltipProvider} from './primitives/Tooltip/Tooltip'
import {studioLayers} from './styles/layers'

/** The shadow root's base: no inherited page styles, and a box-model reset. */
registerStudioStyles(
  'studio-base',
  `:host{all:initial;color:var(--studio-contrast);font-family:var(--studio-font);font-size:13px;font-weight:400;line-height:1.3}` +
    `*{padding:0;margin:0;font-size:100%;font:inherit;vertical-align:baseline;list-style:none;box-sizing:border-box}`,
)

const portalLayerStyle: React.CSSProperties = {
  // Top of Studio's stack (styles/layers.ts): menus and popovers opened
  // from a pane, and the keyframe pill, draw over panes and the toolbar.
  zIndex: studioLayers.portal,
  position: 'fixed',
  inset: 0,
  pointerEvents: 'none',
}

/** Where Studio's menus, popovers and tooltips are portalled to. */
export function PortalLayer({ref}: {ref?: React.Ref<HTMLDivElement>}) {
  return <div ref={ref} style={portalLayerStyle} />
}

export const ProvideStyles: React.FC<{
  target: undefined | HTMLElement
  children: React.ReactNode
}> = (props) => {
  const {target} = props
  // Tokens and CSS modules are adopted into the shadow root (or the document,
  // for the visual regression tests' faux root).
  useLayoutEffect(() => {
    refreshStudioTokenSheet()
    return adoptStudioStyles(
      target ? (target as $IntentionalAny as ShadowRoot) : document,
    )
  }, [target])

  return <>{props.children}</>
}

/** Also in a pane's content that is in the page's DOM (`styles: 'page'`). */
function isInsideStudio(el: HTMLElement): boolean {
  const studioRoot = document.getElementById('backstagejs-studio-root')
  let node: Node | null = el
  while (node && node !== studioRoot) {
    node = node instanceof ShadowRoot ? node.host : node.parentNode
  }
  return node !== null
}

export function withStyledShadow<Props extends {}>(
  Comp: React.ComponentType<Props>,
): React.ComponentType<Props> {
  return (props) => (
    <ProvideStyledShadow>
      <Comp {...props} />
    </ProvideStyledShadow>
  )
}

const ProvideStyledShadow: React.FC<{
  children: React.ReactNode
}> = (props) => {
  const [template, ref] = useState<null | HTMLTemplateElement>(null)
  const [shadowRoot, setShadowRoot] = useState<null | ShadowRoot>(null)

  useLayoutEffect(() => {
    if (!template) return
    const parent = template.parentNode as HTMLElement | null
    if (!parent) return

    parent.toggleAttribute(insideStudioAttr, isInsideStudio(parent))
    const shadowRoot = parent.shadowRoot ?? parent.attachShadow({mode: 'open'})

    setShadowRoot(shadowRoot)

    // no need to cleanup. The parent will be removed anyway if cleanup
    // is needed.
  }, [template])

  const [portalLayerRef, portalLayer] = useRefAndState<HTMLDivElement>(
    undefined as $IntentionalAny,
  )

  if (!shadowRoot) {
    return (
      <template ref={ref} shadow-root={'open'}>
        {props.children}
      </template>
    )
  }

  return ReactDOM.createPortal(
    <ProvideStyles target={shadowRoot as $IntentionalAny as HTMLElement}>
      <>
        <PortalLayer ref={portalLayerRef} />
        <ProvideStudioPortalContainer container={portalLayer}>
          <TooltipProvider>{props.children}</TooltipProvider>
        </ProvideStudioPortalContainer>
      </>
    </ProvideStyles>,
    shadowRoot as $IntentionalAny as HTMLElement,
  )
}
