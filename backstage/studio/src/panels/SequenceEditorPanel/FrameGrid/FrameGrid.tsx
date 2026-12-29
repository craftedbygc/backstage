import {useStudioColorScheme} from '@unseenco/backstage/studio/styles/studioColorScheme'
import {useStudioScale} from '@unseenco/backstage/studio/styles/studioScale'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {prism, val} from '@unseenco/backstage/dataverse'
import React, {useLayoutEffect, useMemo, useRef, useState} from 'react'
import styles from './FrameGrid.module.css'
import createGrid from './createGrid'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'

/**
 * from https://github.com/jonobr1/two.js/blob/758672c280278da2980b57e42ecb96eab4fe7a95/src/utils/get-ratio.js#L20
 */
const getBackingStoreRatio = (ctx: CanvasRenderingContext2D): number => {
  const _ctx = ctx as $FixMe
  return (
    _ctx.webkitBackingStorePixelRatio ||
    _ctx.mozBackingStorePixelRatio ||
    _ctx.msBackingStorePixelRatio ||
    _ctx.oBackingStorePixelRatio ||
    _ctx.backingStorePixelRatio ||
    1
  )
}

const getDevicePixelRatio = () => window.devicePixelRatio || 1

const getRatio = (ctx: CanvasRenderingContext2D) => {
  return getDevicePixelRatio() / getBackingStoreRatio(ctx)
}

const FrameGrid: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  width: number
  height: number
}> = ({layoutP, width, height}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [canvas, canvasRef] = useState<HTMLCanvasElement | null>(null)

  // Drawn at the density it's shown at, so the lines stay sharp.
  const scale = useStudioScale()
  // The grid's colour is read as it's drawn, so a new scheme draws it again.
  const colorScheme = useStudioColorScheme()
  const {ctx, ratio} = useMemo(() => {
    if (!canvas) return {}
    const ctx = canvas.getContext('2d')!
    const ratio = getRatio(ctx) * scale

    return {ctx, ratio}
  }, [canvas, scale])

  useLayoutEffect(() => {
    if (!ctx) return

    canvas!.width = width * ratio!
    canvas!.height = height * ratio!

    const untap = prism(() => {
      const sequence = getStudioSequence(val(layoutP.sheet))
      return {
        ctx,
        clippedSpaceRange: val(layoutP.clippedSpace.range),
        clippedSpaceWidth: val(layoutP.clippedSpace.width),
        unitSpaceToClippedSpace: val(layoutP.clippedSpace.fromUnitSpace),
        height,
        leftPadding: val(layoutP.scaledSpace.leftPadding),
        fps: sequence.subUnitsPerUnit,
        snapToGrid: (n: number) => sequence.closestGridPosition(n),
      }
    }).onChange(
      getStudio().ticker,
      (p) => {
        ctx.save()
        ctx.scale(ratio!, ratio!)
        drawGrid({...p, color: gridColor(canvas!)})
        ctx.restore()
      },
      true,
    )

    return () => {
      untap()
    }
  }, [ctx, ratio, width, height, layoutP, colorScheme])

  return (
    <div
      ref={containerRef}
      className={styles.grid}
      style={{width: width + 'px'}}
    >
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        style={{
          width: width + 'px',
          height: height + 'px',
        }}
      />
    </div>
  )
}

export default FrameGrid

function drawGrid(
  opts: {
    clippedSpaceWidth: number
    height: number
    ctx: CanvasRenderingContext2D
    leftPadding: number
    unitSpaceToClippedSpace: SequenceEditorPanelLayout['clippedSpace']['fromUnitSpace']
    snapToGrid: (posInUnitSpace: number) => number
    color: string
  } & Parameters<typeof createGrid>[0],
) {
  const {clippedSpaceWidth, height, ctx, unitSpaceToClippedSpace, snapToGrid} =
    opts

  ctx.clearRect(0, 0, clippedSpaceWidth, height)

  createGrid(opts, (_posInUnitSpace, isFullSecond) => {
    const posInUnitSpace = snapToGrid(_posInUnitSpace)
    const posInClippedSpace = Math.floor(
      unitSpaceToClippedSpace(posInUnitSpace),
    )

    ctx.strokeStyle = opts.color
    // Frames between seconds are a quarter as strong.
    ctx.globalAlpha = isFullSecond ? 1 : 0.25

    ctx.beginPath()
    ctx.moveTo(posInClippedSpace, 0)
    ctx.lineTo(posInClippedSpace, height)
    ctx.stroke()
    ctx.closePath()
  })
}

/** The board's `--grid` colour, read from the canvas's own styles. */
function gridColor(canvas: HTMLCanvasElement): string {
  return (
    getComputedStyle(canvas).getPropertyValue('--studio-grid').trim() ||
    'rgba(255, 255, 255, 0.04)'
  )
}
