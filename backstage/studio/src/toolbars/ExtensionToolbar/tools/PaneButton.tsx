import React from 'react'
import {val} from '@unseenco/backstage/dataverse'
import {usePrism} from '@unseenco/backstage/react'
import type {ToolConfigPane} from '@unseenco/backstage/studio/BackstageStudio'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {paneIconSource} from '@unseenco/backstage/studio/panels/BasePanel/PaneIcon'
import IconButton from './IconButton'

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
        svgSource: paneIconSource(definition),
        title: definition.title ?? definition.class,
        selected: isOpen,
        onClick: () => getStudio().publicApi.panes.toggle(paneClass),
      }}
      testId={`backstage-pane-button-${paneClass}`}
    />
  )
}

export default PaneButton
