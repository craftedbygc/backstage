import type {GsapTargetDescriptor} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import React from 'react'
import GsapTargetPill from './GsapTargetPill'
import styles from './GsapDetails.module.css'

const GsapInlineTargetRow: React.FC<{
  label: 'targets' | 'trigger'
  targets: GsapTargetDescriptor[]
}> = ({label, targets}) => {
  return (
    <dl className={styles.kv}>
      <dt>{label}</dt>
      <dd className={styles.pills}>
        {targets.length === 0 ? (
          <span className={styles.empty}>(none)</span>
        ) : (
          targets.map((target, index) => (
            <GsapTargetPill
              key={`${target.kind}-${target.label}-${index}`}
              target={target}
            />
          ))
        )}
      </dd>
    </dl>
  )
}

export default GsapInlineTargetRow
