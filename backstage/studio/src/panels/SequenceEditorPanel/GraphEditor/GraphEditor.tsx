import {sheetObjectDisplayName} from '@unseenco/backstage-shared/utils/sheetProps'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {decodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {SequenceTrackId} from '@unseenco/backstage-shared/utils/ids'
import {usePrism} from '@unseenco/backstage/react'
import type {Pointer} from '@unseenco/backstage/dataverse'
import {val} from '@unseenco/backstage/dataverse'
import React, {useState} from 'react'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {contentWidth} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/Right'
import HorizontallyScrollableArea from '@unseenco/backstage/studio/panels/SequenceEditorPanel/DopeSheet/Right/HorizontallyScrollableArea'
import PrimitivePropGraph from './PrimitivePropGraph'
import FrameGrid from '@unseenco/backstage/studio/panels/SequenceEditorPanel/FrameGrid/FrameGrid'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {graphEditorColors} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/graphEditorColors'

export {graphEditorColors}
import styles from './GraphEditor.module.css'
import {clearGraphSegmentHover, hoverGraphSegmentsAt} from './segmentHover'
import type {GraphAxis} from './graphAxis'
import {formatAxisValue} from './graphAxis'

const GraphEditor: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
}> = ({layoutP}) => {
  // The first track reports its values, for the axis.
  const [axis, setAxis] = useState<GraphAxis | null>(null)

  return usePrism(() => {
    const sheet = val(layoutP.sheet)

    const selectedPropsByObject = val(
      getStudio()!.atomP.historic.projects.stateByProjectId[
        sheet.address.projectId
      ].stateBySheetId[sheet.address.sheetId].sequenceEditor
        .selectedPropsByObject,
    )

    const height = val(layoutP.graphEditorDims.height)

    const unitSpaceToScaledSpaceMultiplier = val(
      layoutP.scaledSpace.fromUnitSpace,
    )(1)

    const graphs: Array<React.ReactElement> = []
    const legend: Array<{key: string; label: string; color: string}> = []

    if (selectedPropsByObject) {
      for (const [objectKey, props] of Object.entries(selectedPropsByObject)) {
        const sheetObject = sheet.getObject(objectKey)
        if (!sheetObject) continue
        const validSequenceTracks = val(
          sheetObject.template.getMapOfValidSequenceTracks_forStudio(
            getStudioActiveSequenceVariant(sheetObject.sheet.address),
          ),
        )
        for (const [encodedPathToProp, graphEditorColor] of Object.entries(
          props!,
        )) {
          const pathToProp = decodePathToProp(encodedPathToProp)
          const possibleSequenceTrackId = getDeep(
            validSequenceTracks,
            pathToProp,
          ) as undefined | SequenceTrackId
          if (!possibleSequenceTrackId) continue

          const isFirst = graphs.length === 0
          legend.push({
            key: `${objectKey}-${encodedPathToProp}`,
            label: `${sheetObjectDisplayName(
              sheetObject.address.objectKey,
            )} / ${pathToProp.join('.')}`,
            color: graphEditorColors[graphEditorColor!].iconColor,
          })
          graphs.push(
            <PrimitivePropGraph
              key={`graph-${objectKey}-${encodedPathToProp}`}
              sheetObject={sheetObject}
              pathToProp={pathToProp}
              layoutP={layoutP}
              trackId={possibleSequenceTrackId}
              color={graphEditorColor!}
              onAxis={isFirst ? setAxis : undefined}
            />,
          )
        }
      }
    }

    const width = val(layoutP.rightDims.width)
    const leftWidth = val(layoutP.leftDims.width)
    const padding = val(layoutP.graphEditorDims.padding)
    const space = val(layoutP.graphEditorVerticalSpace.space)
    return (
      <>
        <div
          className={styles.legendColumn}
          style={{width: leftWidth + 'px', height: height + 'px'}}
        >
          {legend.length === 0 ? (
            <p className={styles.legendHint}>
              Pick a property's graph dot in the rows above to plot its curve
              here.
            </p>
          ) : (
            <ul className={styles.legendList}>
              {legend.map((l) => (
                <li key={l.key} title={l.label}>
                  <i style={{background: l.color}} />
                  <span>{l.label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div
          className={styles.editor}
          onPointerLeave={clearGraphSegmentHover}
          style={{
            left: leftWidth + 'px',
            height: height + 'px',
            // @ts-expect-error
            '--unitSpaceToScaledSpaceMultiplier':
              unitSpaceToScaledSpaceMultiplier,
            '--graphEditorVerticalSpace': `${val(
              layoutP.graphEditorVerticalSpace.space,
            )}`,
          }}
        >
          <FrameGrid layoutP={layoutP} width={width} height={height} />
          <div
            className={styles.rows}
            style={{top: padding.top, height: space}}
          />
          <HorizontallyScrollableArea
            layoutP={layoutP}
            height={height}
            absoluteLeft={0}
          >
            <svg
              className={styles.curves}
              onPointerOver={(e) => hoverGraphSegmentsAt(e.target)}
              width={contentWidth}
              height={height}
              viewBox={`0 0 ${contentWidth} ${height}`}
            >
              <g
                style={{
                  transform: `translate(${val(
                    layoutP.scaledSpace.leftPadding,
                  )}px, ${val(layoutP.graphEditorDims.padding.top)}px)`,
                }}
              >
                {graphs}
              </g>
            </svg>
          </HorizontallyScrollableArea>
          {axis && graphs.length > 0 && (
            <div
              className={styles.axis}
              style={
                {
                  top: padding.top,
                  height: space,
                  '--axis-color': axis.color,
                } as React.CSSProperties
              }
              aria-hidden="true"
            >
              {[1, 0.75, 0.5, 0.25, 0].map((e) => (
                <span key={e} style={{top: `${(1 - e) * 100}%`}}>
                  {formatAxisValue(axis.toValueSpace(e))}
                </span>
              ))}
            </div>
          )}
        </div>
      </>
    )
  }, [layoutP, axis])
}

export default GraphEditor
