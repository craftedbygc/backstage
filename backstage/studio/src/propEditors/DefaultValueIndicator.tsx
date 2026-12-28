import React from 'react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  isPropConfSequencable,
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import {getEditableLeafPaths} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {makePropSequenced} from './propEdits'
import {DIVERGED_FROM_SAVED_STATE_TITLE, PropStateMark} from './PropStateMark'

function sequenceProp(
  obj: SheetObject,
  propConfig: PropTypeConfig,
  pathToProp: PathToProp,
) {
  const activeVariant = getStudioActiveSequenceVariant(obj.sheet.address)

  getStudio()!.transaction(({stateEditors}) => {
    for (const path of getEditableLeafPaths(
      obj,
      propConfig,
      pathToProp,
      activeVariant,
    )) {
      makePropSequenced(stateEditors, obj, path, activeVariant, propConfig)
    }
  })
}

const hasSequencableProp = (
  obj: SheetObject,
  propConfig: PropTypeConfig,
  pathToProp: PathToProp,
) =>
  [...iteratePropType(propConfig, pathToProp)].some(
    ({conf, path}) =>
      !isPropConfigComposite(conf) &&
      !obj.template.isNonSequencablePropPath(path),
  )

/**
 * The mark of a prop that isn't sequenced: nothing at its default or saved
 * value, a yellow dot once changed, an outline when set by code. Hovering the
 * row shows the diamond that sequences it.
 */
const DefaultOrStaticValueIndicator: React.FC<{
  /** Kept for callers; a saved override has no mark of its own. */
  hasStaticOverride: boolean
  hasDivergedFromSavedState: boolean
  pathToProp: PathToProp
  obj: SheetObject
  propConfig: PropTypeConfig
  isStatic?: boolean
  isTransient?: boolean
  /** A clip drives the prop, so it can't be sequenced. */
  isLocked?: boolean
}> = (props) => {
  const {
    hasDivergedFromSavedState,
    obj,
    propConfig,
    pathToProp,
    isStatic,
    isTransient,
    isLocked,
  } = props

  const canSequence =
    !isStatic &&
    !isTransient &&
    !isLocked &&
    (isPropConfigComposite(propConfig)
      ? hasSequencableProp(obj, propConfig, pathToProp)
      : isPropConfSequencable(propConfig))

  return !isBackstageLiteStudio() && canSequence ? (
    <PropStateMark
      changed={hasDivergedFromSavedState}
      action="sequence"
      label="Sequence this prop"
      onClick={() => sequenceProp(obj, propConfig, pathToProp)}
      tooltip={
        hasDivergedFromSavedState
          ? `${DIVERGED_FROM_SAVED_STATE_TITLE}. Click to sequence it.`
          : 'Sequence this prop'
      }
    />
  ) : (
    <PropStateMark
      changed={hasDivergedFromSavedState}
      transient={isTransient}
      tooltip={
        hasDivergedFromSavedState
          ? DIVERGED_FROM_SAVED_STATE_TITLE
          : isTransient
            ? 'Set by code (transient). It is never saved.'
            : undefined
      }
    />
  )
}

export default DefaultOrStaticValueIndicator
