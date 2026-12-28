import React from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import Close from '@unseenco/backstage/studio/uiComponents/icons/Close'
import type {
  PropAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import styles from './GraphEditor.module.css'

export type GraphLegendItem = {
  key: string
  label: string
  color: string
  address: WithoutSheetInstance<PropAddress>
}

const closeGraphEditor = () => {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.historic.panels.sequenceEditor.graphEditor.setIsOpen({
      isOpen: false,
    })
  })
}

/** From the keyboard, moves the focus on first: the button is about to go. */
const removeFromGraph = (item: GraphLegendItem, e: React.MouseEvent) => {
  if (e.detail === 0) {
    const row = e.currentTarget.closest('li')
    const neighbour = row?.nextElementSibling ?? row?.previousElementSibling
    neighbour?.querySelector('button')?.focus()
  }
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId.sequenceEditor.removePropFromGraphEditor(
      item.address,
    )
  })
}

/**
 * The column left of the graph: its title, and a row for each plotted prop.
 * A row under the pointer or with focus picks out its curve.
 */
export const GraphLegend: React.FC<{
  items: GraphLegendItem[]
  onHighlight: (key: string | null) => void
  style: React.CSSProperties
}> = ({items, onHighlight, style}) => (
  <div className={styles.legendColumn} style={style}>
    <div className={styles.legendHeader}>
      <h3>Graph Editor</h3>
      <IconButton
        size="sm"
        label="Close graph editor"
        onClick={closeGraphEditor}
      >
        <Close />
      </IconButton>
    </div>
    {items.length === 0 ? (
      <p className={styles.legendHint}>
        Pick a property's graph dot in the rows above to plot its curve here.
      </p>
    ) : (
      <ScrollArea grow viewportClassName={styles.legendScroll}>
        <ul
          className={styles.legendList}
          onPointerLeave={() => onHighlight(null)}
        >
          {items.map((item) => (
            <li
              key={item.key}
              title={item.label}
              onPointerEnter={() => onHighlight(item.key)}
              onFocus={() => onHighlight(item.key)}
              onBlur={() => onHighlight(null)}
            >
              <i style={{background: item.color}} />
              <span>{item.label}</span>
              <button
                type="button"
                className={styles.legendRemove}
                aria-label={`Remove ${item.label} from the graph editor`}
                onClick={(e) => removeFromGraph(item, e)}
              >
                <Close />
              </button>
            </li>
          ))}
        </ul>
      </ScrollArea>
    )}
  </div>
)
