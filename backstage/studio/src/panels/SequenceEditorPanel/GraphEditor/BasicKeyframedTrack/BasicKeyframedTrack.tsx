import {easePoints} from '@unseenco/backstage-shared/sequence/keyframeEase'
import type {
  BasicKeyframedTrack,
  Keyframe,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {
  KeyframeId,
  SequenceTrackId,
} from '@unseenco/backstage-shared/utils/ids'
import {createStudioSheetItemKey} from '@unseenco/backstage-shared/utils/ids'
import type {
  $IntentionalAny,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import type {Pointer} from '@unseenco/backstage/dataverse'
import React, {useEffect, useMemo, useRef, useState} from 'react'
import type {SequenceEditorPanelLayout} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/layout/layout'
import {graphEditorColors} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/GraphEditor'
import type {GraphAxis} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/graphAxis'
import {padExtremums} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/GraphEditor/graphAxis'
import KeyframeEditor from './KeyframeEditor/KeyframeEditor'
import {
  getPropConfigByPath,
  isPropConfigComposite,
  valueInProp,
} from '@unseenco/backstage-shared/propTypes/utils'
import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {val} from '@unseenco/backstage/dataverse'

const noSelection: Partial<Record<KeyframeId, true>> = {}

export type ExtremumSpace = {
  fromValueSpace: (v: number) => number
  toValueSpace: (v: number) => number
  deltaToValueSpace: (v: number) => number
  lock(): VoidFn
}

const BasicKeyframedTrack: React.FC<{
  layoutP: Pointer<SequenceEditorPanelLayout>
  sheetObject: SheetObject
  pathToProp: PathToProp
  trackId: SequenceTrackId
  trackData: BasicKeyframedTrack
  color: keyof typeof graphEditorColors
  onAxis?: (axis: GraphAxis | null) => void
}> = React.memo(
  ({layoutP, trackData, sheetObject, trackId, color, pathToProp, onAxis}) => {
    const propConfig = getPropConfigByPath(
      useVal(sheetObject.template.configPointer),
      pathToProp,
    )! as PropTypeConfig_AllSimples

    if (isPropConfigComposite(propConfig)) {
      console.error(`Composite prop types cannot be keyframed`)
      return <></>
    }

    const [areExtremumsLocked, setAreExtremumsLocked] = useState<boolean>(false)
    const lockExtremums = useMemo(() => {
      const locks = new Set<VoidFn>()
      return function lockExtremums() {
        const shouldLock = locks.size === 0
        locks.add(unlock)
        if (shouldLock) setAreExtremumsLocked(true)

        function unlock() {
          const wasLocked = locks.size > 0
          locks.delete(unlock)
          if (wasLocked && locks.size === 0) setAreExtremumsLocked(false)
        }

        return unlock
      }
    }, [])

    const extremumSpace: ExtremumSpace = useMemo(() => {
      const extremums = padExtremums(
        ...(propConfig.type === 'number'
          ? calculateScalarExtremums(trackData.keyframes, propConfig)
          : calculateNonScalarExtremums(trackData.keyframes)),
      )

      const fromValueSpace = (val: number): number =>
        (val - extremums[0]) / (extremums[1] - extremums[0])

      const toValueSpace = (ex: number): number =>
        extremums[0] + deltaToValueSpace(ex)

      const deltaToValueSpace = (ex: number): number =>
        ex * (extremums[1] - extremums[0])

      return {
        fromValueSpace,
        toValueSpace,
        deltaToValueSpace,
        lock: lockExtremums,
      }
    }, [trackData.keyframes])

    const cachedExtremumSpace = useRef<ExtremumSpace>(
      undefined as $IntentionalAny,
    )
    if (!areExtremumsLocked) {
      cachedExtremumSpace.current = extremumSpace
    }

    const isScalar = propConfig.type === 'number'
    const axisExtremumSpace = cachedExtremumSpace.current
    const axisLabel = pathToProp.join('.')
    useEffect(() => {
      if (!onAxis || !isScalar) return
      onAxis({
        label: axisLabel,
        color: graphEditorColors[color].iconColor,
        toValueSpace: axisExtremumSpace.toValueSpace,
      })
      return () => onAxis(null)
    }, [onAxis, isScalar, axisExtremumSpace, axisLabel, color])

    // The sequencer's keyframe selection, shared with the dope sheet.
    const selectedKeyframeIds = usePrism(
      (): Partial<Record<KeyframeId, true>> =>
        val(
          val(layoutP.selectionAtom).pointer.current.byObjectKey[
            sheetObject.address.objectKey
          ].byTrackId[trackId].byKeyframeId,
        ) ?? noSelection,
      [layoutP, sheetObject, trackId],
    )

    const keyframeEditors = trackData.keyframes.map((kf, index) => (
      <KeyframeEditor
        isSelected={selectedKeyframeIds[kf.id] === true}
        nextIsSelected={
          index + 1 < trackData.keyframes.length &&
          selectedKeyframeIds[trackData.keyframes[index + 1].id] === true
        }
        pathToProp={pathToProp}
        propConfig={propConfig}
        itemKey={createStudioSheetItemKey.forTrackKeyframe(
          sheetObject,
          trackId,
          kf.id,
        )}
        keyframe={kf}
        index={index}
        trackData={trackData}
        layoutP={layoutP}
        sheetObject={sheetObject}
        trackId={trackId}
        isScalar={propConfig.type === 'number'}
        key={kf.id}
        extremumSpace={cachedExtremumSpace.current}
        color={color}
      />
    ))

    const iconColor = graphEditorColors[color].iconColor

    return (
      <g
        style={{
          // @ts-ignore
          '--main-color': iconColor,
        }}
      >
        {keyframeEditors}
      </g>
    )
  },
)

export default BasicKeyframedTrack

type Extremums = [min: number, max: number]

function calculateScalarExtremums(
  keyframes: Keyframe[],
  propConfig: PropTypeConfig_AllSimples,
): Extremums {
  let min = Infinity,
    max = -Infinity

  function check(n: number): void {
    min = Math.min(n, min)
    max = Math.max(n, max)
  }

  keyframes.forEach((cur, i) => {
    const curVal = valueInProp(cur.value, propConfig) as number
    check(curVal)
    if (!cur.connectedRight) return
    const next = keyframes[i + 1]
    if (!next) return
    const diff = (valueInProp(next.value, propConfig) as number) - curVal
    if (cur.ease) {
      for (const [, y] of easePoints(cur.ease)) check(curVal + y * diff)
      return
    }
    check(curVal + cur.handles[3] * diff)
    check(curVal + next.handles[1] * diff)
  })

  return [min, max]
}

function calculateNonScalarExtremums(keyframes: Keyframe[]): Extremums {
  let min = 0,
    max = 1

  function check(n: number): void {
    min = Math.min(n, min)
    max = Math.max(n, max)
  }

  keyframes.forEach((cur, i) => {
    if (!cur.connectedRight) return
    const next = keyframes[i + 1]
    if (!next) return
    if (cur.ease) {
      for (const [, y] of easePoints(cur.ease)) check(y)
      return
    }
    check(cur.handles[3])
    check(next.handles[1])
  })

  return [min, max]
}
