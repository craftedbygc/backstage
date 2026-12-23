import React from 'react'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import type {ToolConfigPane} from '@unseenco/backstage/studio/BackstageStudio'
import getStudio from '@unseenco/backstage/studio/getStudio'
import IconButton from './IconButton'

/** A window, for panes without an icon. */
const defaultIcon = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M2 6h12"/></svg>`

/** An extension's button for one of its panes: opens, closes, and shows which. */
const PaneButton: React.FC<{config: ToolConfigPane}> = ({config}) => {
  const {pane: paneClass} = config
  const {definition, isOpen} = usePrism(() => {
    const {atomP, paneManager} = getStudio()
    return {
      definition: val(
        atomP.ephemeral.extensions.paneClasses[paneClass].classDefinition,
      ),
      isOpen: Object.values(val(paneManager.allPanesD)).some(
        (instance) => instance!.definition.class === paneClass,
      ),
    }
  }, [paneClass])

  // Its extension was reconfigured without the pane.
  if (!definition) return null

  return (
    <IconButton
      config={{
        type: 'Icon',
        svgSource: definition.icon ?? defaultIcon,
        title: definition.title ?? definition.class,
        selected: isOpen,
        onClick: () => getStudio().publicApi.panes.toggle(paneClass),
      }}
      testId={`backstage-pane-button-${paneClass}`}
    />
  )
}

export default PaneButton
