import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {getAnimationEntryForSheetObject} from '@unseenco/backstage-shared/gsap/gsapAnimationRegistry'
import {gsapStudioRegistryRevisionPointer} from '@unseenco/backstage-shared/gsap/gsapStudioRegistryRevision'
import {introspectGsapAnimationDetails} from '@unseenco/backstage-shared/gsap/introspectGsapTweenDetails'
import {
  getScrollTriggerEntryForSheetObject,
  introspectScrollTriggerDetails,
} from '@unseenco/backstage-shared/gsap/introspectScrollTriggerDetails'
import {
  isGsapScrollTriggerSheetObjectKey,
  isGsapSheetObjectKey,
} from '@unseenco/backstage-shared/gsap/gsapSheetObjectKey'
import {usePrism} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import GsapInlineTargetRow from './GsapInlineTargetRow'
import GsapTweenBlockSection from './GsapTweenBlockSection'
import GsapVarsList from './GsapVarsList'
import styles from './GsapDetails.module.css'

const GsapScrollTriggerDetailsView: React.FC<{
  sheetObject: SheetObject
}> = ({sheetObject}) => {
  const details = usePrism(() => {
    val(gsapStudioRegistryRevisionPointer)
    val(
      sheetObject.template.project.pointers.historic.sheetsById[
        sheetObject.address.sheetId
      ],
    )
    const entry = getScrollTriggerEntryForSheetObject(sheetObject)
    if (!entry) return null
    return introspectScrollTriggerDetails(entry)
  }, [sheetObject])

  if (!details) {
    return (
      <div className={styles.ro}>
        <p className={styles.message}>
          No ScrollTrigger registry entry for this object. Register it with
          backstage-gsap first.
        </p>
      </div>
    )
  }

  return (
    <div className={styles.ro}>
      <section className={styles.blk}>
        <h3>{details.label}</h3>
        <GsapInlineTargetRow label="trigger" targets={details.triggerTargets} />
        <div className={styles.sub}>vars</div>
        <GsapVarsList rows={details.vars} />
      </section>
      {details.linkedAnimationBlocks.map((block) => (
        <GsapTweenBlockSection key={block.name} block={block} />
      ))}
    </div>
  )
}

const GsapAnimationDetailsView: React.FC<{sheetObject: SheetObject}> = ({
  sheetObject,
}) => {
  const blocks = usePrism(() => {
    val(gsapStudioRegistryRevisionPointer)
    val(
      sheetObject.template.project.pointers.historic.sheetsById[
        sheetObject.address.sheetId
      ],
    )
    const entry = getAnimationEntryForSheetObject(sheetObject)
    if (!entry?.animation) return null
    return introspectGsapAnimationDetails(entry.animation, {
      registrationLabel: entry.label,
    }).blocks
  }, [sheetObject])

  if (!blocks) {
    return (
      <div className={styles.ro}>
        <p className={styles.message}>
          No GSAP animation registry entry for this object. Register it with
          backstage-gsap first.
        </p>
      </div>
    )
  }

  return (
    <div className={styles.ro}>
      {blocks.map((block) => (
        <GsapTweenBlockSection key={block.name} block={block} />
      ))}
    </div>
  )
}

const GsapReadOnlyDetailsPanel: React.FC<{sheetObject: SheetObject}> = ({
  sheetObject,
}) => {
  const objectKey = sheetObject.address.objectKey
  if (!isGsapSheetObjectKey(objectKey)) {
    return null
  }
  if (isGsapScrollTriggerSheetObjectKey(objectKey)) {
    return <GsapScrollTriggerDetailsView sheetObject={sheetObject} />
  }
  return <GsapAnimationDetailsView sheetObject={sheetObject} />
}

export default GsapReadOnlyDetailsPanel
