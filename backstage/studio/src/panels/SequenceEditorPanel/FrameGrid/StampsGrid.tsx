import type {ISequencePositionFormatter} from '@unseenco/backstage/sequences/Sequence'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import React, {useLayoutEffect, useRef, useState} from 'react'
import styles from './FrameGrid.module.css'
import createGrid from './createGrid'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

const StampsGrid: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  width: number
  height: number
}> = ({layoutP, width}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [fullSecondStampsContainer, fullSecondStampsContainerRef] =
    useState<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    if (!fullSecondStampsContainer) return

    return prism(() => {
      const sequence = getStudioSequence(val(layoutP.sheet))
      return {
        fullSecondStampsContainer,
        clippedSpaceRange: val(layoutP.clippedSpace.range),
        clippedSpaceWidth: val(layoutP.clippedSpace.width),
        unitSpaceToClippedSpace: val(layoutP.clippedSpace.fromUnitSpace),
        leftPadding: val(layoutP.scaledSpace.leftPadding),
        fps: sequence.subUnitsPerUnit,
        sequencePositionFormatter: sequence.positionFormatter,
        snapToGrid: (n: number) => sequence.closestGridPosition(n),
      }
    }).onChange(getStudio().ticker, drawStamps, true)
  }, [fullSecondStampsContainer, width, layoutP])

  return (
    <div
      ref={containerRef}
      className={styles.grid}
      style={{width: width + 'px'}}
    >
      <div className={styles.stamps} style={{width: width + 'px'}}>
        <div
          ref={fullSecondStampsContainerRef}
          style={{position: 'absolute', inset: 0}}
        />
      </div>
    </div>
  )
}

export default StampsGrid

function drawStamps(
  opts: {
    fullSecondStampsContainer: HTMLDivElement
    sequencePositionFormatter: ISequencePositionFormatter
    snapToGrid: (posInUnitSpace: number) => number
    unitSpaceToClippedSpace: SequenceEditorPanelLayout['clippedSpace']['fromUnitSpace']
  } & Parameters<typeof createGrid>[0],
) {
  const {
    fullSecondStampsContainer,
    sequencePositionFormatter,
    snapToGrid,
    unitSpaceToClippedSpace,
  } = opts
  let innerHTML = ''

  createGrid(opts, (_posInUnitSpace, isFullUnit) => {
    const posInUnitSpace = snapToGrid(_posInUnitSpace)
    const posInClippedSpace = unitSpaceToClippedSpace(posInUnitSpace)

    if (isFullUnit) {
      innerHTML += createStampClass(
        sequencePositionFormatter.formatFullUnitForGrid(posInUnitSpace),
        posInClippedSpace,
        'full-unit',
      )
    } else {
      innerHTML += createStampClass(
        sequencePositionFormatter.formatSubUnitForGrid(posInUnitSpace),
        posInClippedSpace,
        'sub-unit',
      )
    }
  })

  fullSecondStampsContainer.innerHTML = innerHTML
}

function createStampClass(
  pos: string,
  x: number,
  type: 'full-unit' | 'sub-unit',
) {
  return `<span class="${styles.tick}"${
    type === 'sub-unit' ? ' data-sub' : ''
  } style="transform: translate3d(${x.toFixed(1)}px, 0, 0);">${pos}</span>`
}
