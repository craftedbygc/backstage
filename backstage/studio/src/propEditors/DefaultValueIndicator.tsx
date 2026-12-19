import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {transparentize} from 'polished'
import React from 'react'
import styled from 'styled-components'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import {nextPrevCursorsTheme} from './NextPrevKeyframeCursors'
import {
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import {getStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import SavedStateDiamondWrapper, {
  DIVERGED_FROM_SAVED_STATE_TITLE,
} from './SavedStateDiamondWrapper'
import {studioAccent} from '@unseenco/backstage/studio/uiComponents/studioTokens'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'

const theme = {
  defaultState: {
    color: transparentize(0.8, `#C4C4C4`),
    hoverColor: transparentize(0.15, nextPrevCursorsTheme.onColor),
  },
  withStaticOverride: {
    get color() {
      return transparentize(0.2, studioAccent.staticIndicator)
    },
    hoverColor: transparentize(0.15, nextPrevCursorsTheme.onColor),
  },
}

const Container = styled.div<{
  hasStaticOverride: boolean
  $isNonInteractive?: boolean
}>`
  width: 16px;
  margin: 0 0px 0 2px;
  display: flex;
  justify-content: center;
  align-items: center;
  cursor: ${(props) => (props.$isNonInteractive ? 'default' : 'pointer')};
  line-height: 0;

  color: ${(props) =>
    props.hasStaticOverride
      ? theme.withStaticOverride.color
      : theme.defaultState.color};

  ${(props) =>
    props.$isNonInteractive
      ? ''
      : `&:hover {
    color: ${
      props.hasStaticOverride
        ? theme.withStaticOverride.hoverColor
        : theme.defaultState.hoverColor
    };
  }`}
`

function sequenceProp(
  obj: SheetObject,
  propConfig: PropTypeConfig,
  pathToProp: PathToProp,
) {
  const activeVariant = getStudioActiveSequenceVariant(obj.sheet.address)

  getStudio()!.transaction(({stateEditors}) => {
    for (const {path, conf} of iteratePropType(propConfig, pathToProp)) {
      if (isPropConfigComposite(conf)) continue
      const propAddress = {
        ...obj.address,
        pathToProp: path,
        sequenceVariant: activeVariant,
      }

      stateEditors.coreByProject.historic.sheetsById.sequence.setPrimitivePropAsSequenced(
        propAddress,
        propConfig,
      )
    }
  })
}

const DefaultOrStaticValueIndicator: React.FC<{
  hasStaticOverride: boolean
  hasDivergedFromSavedState: boolean
  pathToProp: PathToProp
  obj: SheetObject
  propConfig: PropTypeConfig
  isStatic?: boolean
  isTransient?: boolean
}> = (props) => {
  const {
    hasStaticOverride,
    hasDivergedFromSavedState,
    obj,
    propConfig,
    pathToProp,
    isStatic,
    isTransient,
  } = props

  const usesOutlineStyle = isStatic || isTransient || isBackstageLiteStudio()

  if (usesOutlineStyle) {
    const showBlueOverride = Boolean(
      isStatic && !isTransient && hasStaticOverride,
    )

    let title: string
    if (hasDivergedFromSavedState) {
      title = DIVERGED_FROM_SAVED_STATE_TITLE
    } else if (isTransient) {
      title = 'This is a transient prop'
    } else if (showBlueOverride) {
      title = 'Static prop — the default value is overridden'
    } else {
      title = 'This is a static prop'
    }

    return (
      <Tooltip content={title}>
        <Container hasStaticOverride={showBlueOverride} $isNonInteractive>
          <SavedStateDiamondWrapper
            hasDivergedFromSavedState={hasDivergedFromSavedState}
            variant="outline"
          />
        </Container>
      </Tooltip>
    )
  }

  return (
    <Tooltip
      content={
        hasDivergedFromSavedState
          ? DIVERGED_FROM_SAVED_STATE_TITLE
          : 'Sequence this prop'
      }
    >
      <Container
        hasStaticOverride={hasStaticOverride}
        onClick={() => sequenceProp(obj, propConfig, pathToProp)}
      >
        <SavedStateDiamondWrapper
          hasDivergedFromSavedState={hasDivergedFromSavedState}
          variant="filled"
          title={
            hasStaticOverride
              ? 'The default value is overridden'
              : 'This is the default value for this prop'
          }
        />
      </Container>
    </Tooltip>
  )
}

export default DefaultOrStaticValueIndicator
