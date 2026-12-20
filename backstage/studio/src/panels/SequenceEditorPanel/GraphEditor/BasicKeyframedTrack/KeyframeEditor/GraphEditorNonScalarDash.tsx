import React from 'react'
import styles from './KeyframeEditor.module.css'
import type KeyframeEditor from './KeyframeEditor'
import type {Keyframe} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import {transformBox} from './Curve'

type IProps = Parameters<typeof KeyframeEditor>[0]

const GraphEditorNonScalarDash: React.FC<IProps> = (props) => {
  const {index, trackData} = props

  const pathD = `M 0 0 L 1 1`

  const transform = transformBox(
    trackData.keyframes[index].position,
    props.extremumSpace.fromValueSpace(0),
    0,
    props.extremumSpace.fromValueSpace(1) -
      props.extremumSpace.fromValueSpace(0),
  )

  return (
    <>
      <path
        className={styles.dash}
        d={pathD}
        style={{
          transform,
        }}
      />
    </>
  )
}

export default GraphEditorNonScalarDash
