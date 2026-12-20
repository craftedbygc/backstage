import {val} from '@unseenco/backstage/dataverse'
import React from 'react'
import {ConnectorLine} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/keyframeRowUI/ConnectorLine'
import styles from './Keyframe.module.css'
import {singleKeyframeEditorPropsAreEqual} from './keyframeDopeSheetVisualEqual'
import type {ISingleKeyframeEditorProps} from './singleKeyframeEditorTypes'

export type {ISingleKeyframeEditorProps} from './singleKeyframeEditorTypes'

/**
 * A keyframe's dot (`.kf`) and the connector to the next keyframe (`.span`).
 * Plain elements: the track handles their drags, clicks, menus and popovers
 * by delegation (`useKeyframeTrackGestures`), finding them by
 * `data-kf-index` and `data-conn-index`.
 */
const SingleKeyframeEditor: React.FC<ISingleKeyframeEditorProps> = React.memo(
  (props) => {
    const {keyframe: cur, next, index} = props
    const connected = cur.connectedRight && !!next
    const isSquare = !!cur.type && cur.type !== 'bezier'

    return (
      <div
        className={styles.editor}
        style={{
          left: `calc(${val(
            props.layoutP.scaledSpace.leftPadding,
          )}px + calc(var(--unitSpaceToScaledSpaceMultiplier) * ${
            cur.position
          }px))`,
        }}
      >
        <div
          className={styles.hit}
          data-kf-index={index}
          data-active={props.isActive ? '' : undefined}
          data-pi-key={props.itemKey}
        />
        <div
          className={styles.kf}
          data-shape={isSquare ? 'square' : undefined}
          data-sel={props.isSelected ? '' : undefined}
        />
        {connected ? (
          <ConnectorLine
            index={index}
            connectorLengthInUnitSpace={next.position - cur.position}
            tweenLabel={cur.tweenLabel}
            isPopoverOpen={props.isConnectorOpen}
            isSelected={props.isSelected && props.nextIsSelected}
          />
        ) : null}
      </div>
    )
  },
  singleKeyframeEditorPropsAreEqual,
)

SingleKeyframeEditor.displayName = 'SingleKeyframeEditor'

export default SingleKeyframeEditor
