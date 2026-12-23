import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import {usePrism} from '@unseenco/backstage/react'
import {Menu, MenuItem} from '@unseenco/backstage/studio/primitives'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {stableVal} from '@unseenco/backstage/studio/utils/stableVal'
import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import React from 'react'
import {describeClipUses, getClipsPlayingObject, pluralClips} from './clipModel'
import {findObjectOfClipUse, showClipUse} from './openClip'
import styles from './SequenceClips.module.css'

/**
 * `3 clips`, on an object whose animation is played by clips elsewhere. Lists
 * them, to go to one and edit the animation while it plays there.
 */
const ClipUsesTag: React.FC<{sheetObject: SheetObject}> = ({sheetObject}) => {
  const uses = usePrism(
    () =>
      stableVal(
        'uses',
        () =>
          getClipsPlayingObject(
            sheetObject.template.project,
            sheetObject.address,
          ),
        [],
      ),
    [sheetObject],
  )
  if (uses.length === 0) return null
  return (
    // The tag is in rows that select on click
    <span onClick={(e) => e.stopPropagation()}>
      <Menu
        align="end"
        trigger={
          <button type="button" className={styles.uses}>
            {pluralClips(uses.length)}
          </button>
        }
        tooltip={`Editing this animation also changes the clips in ${describeClipUses(uses)}. Click to preview it in one.`}
      >
        {uses.map((use) => {
          const host = findObjectOfClipUse(sheetObject, use)
          return (
            <MenuItem
              key={`${use.sheetId} ${use.objectKey} ${use.trackId}`}
              disabled={!host}
              onClick={() => host && showClipUse(host, use)}
            >
              {`${use.sheetId} / ${sheetObjectDisplayName(use.objectKey)} at ${use.clip.start.toFixed(2)}${
                host && isSheetInPageMode(host.sheet) ? '%' : 's'
              }`}
            </MenuItem>
          )
        })}
      </Menu>
    </span>
  )
}

export default ClipUsesTag
