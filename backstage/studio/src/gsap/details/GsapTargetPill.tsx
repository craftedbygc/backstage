import type {GsapTargetDescriptor} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import {readGsapObjectPreviewEntries} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import {useDomElementHighlight} from '@unseenco/backstage/studio/gsap/useDomElementHighlight'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import React from 'react'
import styles from './GsapDetails.module.css'

const GsapObjectPreviewPopover: React.FC<{value: unknown}> = ({value}) => {
  const entries = readGsapObjectPreviewEntries(value)
  if (entries.length === 0) {
    return <span>(no enumerable keys)</span>
  }
  return (
    <dl className={styles.preview}>
      {entries.map((row) => (
        <React.Fragment key={row.key}>
          <dt>{row.key}</dt>
          <dd title={row.displayValue}>{row.displayValue}</dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

const GsapTargetPill: React.FC<{target: GsapTargetDescriptor}> = ({target}) => {
  const {showElementHighlight, hideElementHighlight} = useDomElementHighlight()

  if (target.kind === 'element') {
    return (
      <Tooltip content={`Page element ${target.label}`}>
        <button
          type="button"
          className={styles.tp}
          data-kind="element"
          onMouseEnter={() => {
            showElementHighlight(target.element)
          }}
          onMouseLeave={() => {
            hideElementHighlight()
          }}
          onClick={() => {
            if (target.element.isConnected) {
              target.element.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
              })
            }
          }}
        >
          <span className={styles.tpKind}>Element</span>
          <span>{target.label}</span>
        </button>
      </Tooltip>
    )
  }

  return (
    <Tooltip
      content={<GsapObjectPreviewPopover value={target.value} />}
      delay={200}
      wrap
    >
      <button type="button" className={styles.tp} data-kind="object">
        <span className={styles.tpKind}>Object</span>
        <span>{target.label}</span>
      </button>
    </Tooltip>
  )
}

export default GsapTargetPill
