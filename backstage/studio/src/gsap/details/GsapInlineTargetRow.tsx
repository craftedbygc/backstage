import type {GsapTargetDescriptor} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import React from 'react'
import GsapTargetPill from './GsapTargetPill'
import styles from './GsapDetails.module.css'

/** Staggers often have hundreds of targets; past the first few, a count says more. */
const MAX_PILLS = 6

const GsapInlineTargetRow: React.FC<{
  label: 'targets' | 'trigger' | 'target'
  targets: GsapTargetDescriptor[]
}> = ({label, targets}) => {
  const hiddenCount = targets.length - MAX_PILLS
  return (
    <dl className={styles.kv}>
      <dt>{label}</dt>
      <dd className={styles.pills}>
        {targets.length === 0 ? (
          <span className={styles.empty}>(none)</span>
        ) : (
          targets
            .slice(0, MAX_PILLS)
            .map((target, index) => (
              <GsapTargetPill
                key={`${target.kind}-${target.label}-${index}`}
                target={target}
              />
            ))
        )}
        {hiddenCount > 0 && (
          <span className={styles.empty}>+{hiddenCount} more</span>
        )}
      </dd>
    </dl>
  )
}

export default GsapInlineTargetRow
