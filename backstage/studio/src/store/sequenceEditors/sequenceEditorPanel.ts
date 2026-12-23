/**
 * Edits the graph editor's props and the markers of a sheet's sequence editor.
 * Studio Lite is built without this module.
 */
import type {
  PropAddress,
  SheetAddress,
  SheetObjectAddress,
  WithoutSheetInstance,
} from '@unseenco/backstage-shared/utils/addresses'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {SequenceMarkerId} from '@unseenco/backstage-shared/utils/ids'
import removePathFromObject from '@unseenco/backstage-shared/utils/removePathFromObject'
import {pointableSetUtil} from '@unseenco/backstage-shared/utils/PointableSet'
import {graphEditorColors} from '@unseenco/backstage/studio/panels/SequenceEditorPanel/graphEditorColors'
import {stateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import type {StudioHistoricStateSequenceEditorMarker} from '@unseenco/backstage/studio/store/types'
import {current, isDraft} from 'immer'
import keyBy from 'lodash-es/keyBy'

const _ensure = (p: WithoutSheetInstance<SheetAddress>) =>
  stateEditors.studio.historic.projects.stateByProjectId.stateBySheetId._ensure(
    p,
  ).sequenceEditor

export function addPropToGraphEditor(p: WithoutSheetInstance<PropAddress>) {
  const {selectedPropsByObject} = _ensure(p)
  if (!selectedPropsByObject[p.objectKey]) {
    selectedPropsByObject[p.objectKey] = {}
  }
  const selectedProps = selectedPropsByObject[p.objectKey]!

  const path = encodePathToProp(p.pathToProp)

  const possibleColors = new Set<string>(Object.keys(graphEditorColors))
  // `_ensure` may have just created this object in this recipe,
  // in which case it's a plain object, not a draft.
  for (const [_, selectedProps] of Object.entries(
    isDraft(selectedPropsByObject)
      ? current(selectedPropsByObject)
      : selectedPropsByObject,
  )) {
    for (const [_, takenColor] of Object.entries(selectedProps!)) {
      possibleColors.delete(takenColor!)
    }
  }

  const color =
    possibleColors.size > 0
      ? possibleColors.values().next().value
      : Object.keys(graphEditorColors)[0]

  selectedProps[path] = color
}

export function removePropFromGraphEditor(
  p: WithoutSheetInstance<PropAddress>,
) {
  const {selectedPropsByObject} = _ensure(p)
  if (!selectedPropsByObject[p.objectKey]) {
    return
  }
  const selectedProps = selectedPropsByObject[p.objectKey]!

  const path = encodePathToProp(p.pathToProp)

  if (selectedProps[path]) {
    removePathFromObject(selectedPropsByObject, [p.objectKey, path])
  }
}

export function forgetObject(p: WithoutSheetInstance<SheetObjectAddress>) {
  delete _ensure(p).selectedPropsByObject[p.objectKey]
}

function _ensureMarkers(sheetAddress: SheetAddress) {
  const sequenceEditor = _ensure(sheetAddress)

  if (!sequenceEditor.markerSet) {
    sequenceEditor.markerSet = pointableSetUtil.create()
  }

  return sequenceEditor.markerSet
}

export function replaceMarkers(p: {
  sheetAddress: SheetAddress
  markers: Array<StudioHistoricStateSequenceEditorMarker>
  snappingFunction: (p: number) => number
}) {
  const currentMarkerSet = _ensureMarkers(p.sheetAddress)

  const sanitizedMarkers = p.markers
    .filter((marker) => {
      if (!isFinite(marker.position)) return false

      return true // marker looks valid
    })
    .map((marker) => ({
      ...marker,
      position: p.snappingFunction(marker.position),
    }))

  const newMarkersById = keyBy(sanitizedMarkers, 'id')

  /** Usually starts as the "unselected" markers */
  let markersThatArentBeingReplaced = pointableSetUtil.filter(
    currentMarkerSet,
    (marker) => marker && !newMarkersById[marker.id],
  )

  const markersThatArentBeingReplacedByPosition = keyBy(
    Object.values(markersThatArentBeingReplaced.byId),
    'position',
  )

  // If the new transformed markers overlap with any existing markers,
  // we remove the overlapped markers
  sanitizedMarkers.forEach(({position}) => {
    const existingMarkerAtThisPosition =
      markersThatArentBeingReplacedByPosition[position]
    if (existingMarkerAtThisPosition) {
      markersThatArentBeingReplaced = pointableSetUtil.remove(
        markersThatArentBeingReplaced,
        existingMarkerAtThisPosition.id,
      )
    }
  })

  Object.assign(
    currentMarkerSet,
    pointableSetUtil.merge([
      markersThatArentBeingReplaced,
      pointableSetUtil.create(
        sanitizedMarkers.map((marker) => [marker.id, marker]),
      ),
    ]),
  )
}

export function removeMarker(options: {
  sheetAddress: SheetAddress
  markerId: SequenceMarkerId
}) {
  const currentMarkerSet = _ensureMarkers(options.sheetAddress)
  Object.assign(
    currentMarkerSet,
    pointableSetUtil.remove(currentMarkerSet, options.markerId),
  )
}

export function updateMarker(options: {
  sheetAddress: SheetAddress
  markerId: SequenceMarkerId
  label: string
}) {
  const currentMarkerSet = _ensureMarkers(options.sheetAddress)
  const marker = currentMarkerSet.byId[options.markerId]
  if (marker !== undefined) marker.label = options.label
}
