import React, {useContext} from 'react'

/**
 * Where Studio's popups mount: the portal layer inside Studio's shadow root,
 * so they get Studio's adopted styles and stay out of the host page.
 *
 * Base UI parts take it as their portal container:
 *
 * ```tsx
 * <Popover.Portal container={useStudioPortalContainer()}>
 * ```
 *
 * `null` until the layer has mounted; Base UI then waits rather than portalling
 * to `document.body`.
 */
const StudioPortalContainerContext = React.createContext<HTMLElement | null>(
  null,
)

export const ProvideStudioPortalContainer: React.FC<{
  container: HTMLElement | null | undefined
  children: React.ReactNode
}> = ({container, children}) => (
  <StudioPortalContainerContext.Provider value={container ?? null}>
    {children}
  </StudioPortalContainerContext.Provider>
)

export function useStudioPortalContainer(): HTMLElement | null {
  return useContext(StudioPortalContainerContext)
}
