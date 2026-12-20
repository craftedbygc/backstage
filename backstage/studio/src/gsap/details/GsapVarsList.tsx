import type {GsapVarDisplayRow} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import React from 'react'
import styles from './GsapDetails.module.css'

const GsapVarsList: React.FC<{rows: GsapVarDisplayRow[]}> = ({rows}) => {
  if (rows.length === 0) {
    return (
      <dl className={styles.kv}>
        <dt>—</dt>
        <dd>(empty)</dd>
      </dl>
    )
  }
  return (
    <dl className={styles.kv}>
      {rows.map((row) => (
        <React.Fragment key={row.key}>
          <dt title={row.key}>{row.key}</dt>
          <dd title={row.displayValue}>{row.displayValue}</dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

export default GsapVarsList
