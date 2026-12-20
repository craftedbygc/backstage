import type {GsapTweenDetailsBlock} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import React from 'react'
import GsapInlineTargetRow from './GsapInlineTargetRow'
import GsapVarsList from './GsapVarsList'
import styles from './GsapDetails.module.css'

const GsapTweenBlockSection: React.FC<{block: GsapTweenDetailsBlock}> = ({
  block,
}) => {
  return (
    <section className={styles.blk}>
      <h3>{block.name}</h3>
      <GsapInlineTargetRow label="targets" targets={block.targets} />
      <div className={styles.sub}>vars</div>
      <GsapVarsList rows={block.vars} />
    </section>
  )
}

export default GsapTweenBlockSection
