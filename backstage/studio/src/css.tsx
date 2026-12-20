import React, {useLayoutEffect, useState} from 'react'
import ReactDOM from 'react-dom'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import useRefAndState from './utils/useRefAndState'
import {refreshStudioTokenSheet} from './styles/tokens'
import {adoptStudioStyles, registerStudioStyles} from './styles/styleRegistry'
import {ProvideStudioPortalContainer} from './uiComponents/studioPortal'
import {TooltipProvider} from './primitives/Tooltip/Tooltip'

/** The shadow root's base: no inherited page styles, and a box-model reset. */
registerStudioStyles(
  'studio-base',
  `:host{all:initial;color:white;font-family:var(--studio-font);font-size:13px;font-weight:400;line-height:1.3}` +
    `*{padding:0;margin:0;font-size:100%;font:inherit;vertical-align:baseline;list-style:none;box-sizing:border-box}`,
)

const portalLayerStyle: React.CSSProperties = {
  // Above the panes (floating ones stack at 10-99 under the toolbar's 100,
  // see paneStack.ts; docked BasePanel .wrapper is 1000), which share its
  // stacking context: menus and popovers opened from a pane draw over it.
  zIndex: 1001,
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
    const {parentNode} = template
    if (!parentNode) return

    const hadShadowRoot =
      // @ts-ignore
      !!parentNode.shadowRoot

    const shadowRoot = hadShadowRoot
      ? // @ts-ignore
        parent.shadowRoot
      : (parentNode as HTMLElement).attachShadow({
          mode: 'open',
        })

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
