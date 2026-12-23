import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {usePrism} from '@unseenco/backstage/react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import React from 'react'
import {describeClipUses, getClipsPlayingObject, pluralClips} from './clipModel'
import styles from './SequenceClips.module.css'

/** `3 clips`, on an object whose animation is played by clips elsewhere. */
const ClipUsesTag: React.FC<{sheetObject: SheetObject}> = ({sheetObject}) => {
  const uses = usePrism(
    () =>
      stableVal(
        'uses',
        () => {
          const uses = getClipsPlayingObject(
            sheetObject.template.project,
            sheetObject.address,
          )
          return {count: uses.length, places: describeClipUses(uses)}
        },
        [],
      ),
    [sheetObject],
  )
  if (uses.count === 0) return null
  return (
    <Tooltip
      content={`Editing this animation also changes the clips in ${uses.places}`}
    >
      <span className={styles.uses}>{pluralClips(uses.count)}</span>
    </Tooltip>
  )
}

export default ClipUsesTag
