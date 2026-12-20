import type {FC} from 'react'
import React from 'react'
import {Outline} from '@unseenco/backstage/studio/uiComponents/icons'
import styles from './DetailPanel.module.css'

const EmptyState: FC = () => {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <Outline />
      </span>
      <b>Nothing selected</b>
      <p>Select an object in the outline to see its props.</p>
      {/* Links like this should probably be managed centrally so that we can
      have a process for updating them when the docs change. */}
      <a
        href="https://backstage.unseen.co/docs/guide/manual/objects"
        target="_blank"
      >
        Learn more about objects
      </a>
    </div>
  )
}

export default EmptyState
