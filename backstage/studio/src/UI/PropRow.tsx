import React from 'react'
import {getPointerParts} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import {getPropConfigByPath} from '@unseenco/backstage-shared/propTypes/utils'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {contextActor} from '@unseenco/backstage/studio/uiComponents/chordial/contextActor'
import DeterminePropEditorForDetail from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail'
import {IgnoreDetailFilter} from '@unseenco/backstage/studio/panels/DetailPanel/detailFilter'
import styles from '@unseenco/backstage/studio/panels/DetailPanel/DeterminePropEditorForDetail/detailRows.module.css'

/**
 * Studio opens its menus from one listener on its root. That one sees only the
 * host of the shadow root this row is in, or nothing outside of Studio.
 */
const openContextMenu = ({nativeEvent}: React.MouseEvent) => {
  // Hidden, Studio has nowhere to show it.
  if (getStudio().ui.isHidden) return
  contextActor.send({type: 'rclick', mouseEvent: nativeEvent})
}

/** A prop as the details pane shows it, for `studio.ui.renderProp()`. */
const PropRow: React.FC<{pointer: Pointer<$FixMe>}> = ({pointer}) => {
  const {root, path} = getPointerParts(pointer)
  const obj = root as $FixMe as SheetObject
  const propConfig = getPropConfigByPath(
    useVal(obj.template.configPointer),
    path,
  )
  // The object was reconfigured without it.
  if (!propConfig) return null

  const isWholeObject = path.length === 0
  const editor = (
    <DeterminePropEditorForDetail
      obj={obj}
      pointerToProp={pointer}
      propConfig={propConfig as $FixMe}
      visualIndentation={1}
      // All of its props, without the details pane's own heading.
      hideRootHeader={isWholeObject}
    />
  )
  return (
    <IgnoreDetailFilter value={true}>
      <div
        // Keeps the column for keyframe marks. An object's list has its own.
        className={isWholeObject ? undefined : cx(styles.list, styles.separate)}
        onContextMenu={openContextMenu}
      >
        {editor}
      </div>
    </IgnoreDetailFilter>
  )
}

export default PropRow
