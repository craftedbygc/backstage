import React from 'react'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {
  SequencedDiamondSvg,
  StaticDiamondSvg,
  StaticDiamondWithOuterSvg,
} from './propIndicatorIcons'

export const DIVERGED_FROM_SAVED_STATE_TITLE =
  'This value has been modified from the saved version'

const SavedStateDiamondWrapper: React.FC<{
  hasDivergedFromSavedState: boolean
  layout?: 'static' | 'sequenced'
  variant?: 'filled' | 'outline'
  title?: string
}> = ({
  hasDivergedFromSavedState,
  layout = 'static',
  variant = 'filled',
  title,
}) => {
  const resolvedTitle = hasDivergedFromSavedState
    ? DIVERGED_FROM_SAVED_STATE_TITLE
    : title

  let diamond: React.ReactNode
  if (layout === 'sequenced') {
    diamond = <SequencedDiamondSvg showOuter={hasDivergedFromSavedState} />
  } else if (hasDivergedFromSavedState) {
    diamond = (
      <StaticDiamondWithOuterSvg variant={variant} title={resolvedTitle} />
    )
  } else {
    diamond = <StaticDiamondSvg variant={variant} title={resolvedTitle} />
  }

  if (!hasDivergedFromSavedState) {
    return <>{diamond}</>
  }

  return (
    <Tooltip content={DIVERGED_FROM_SAVED_STATE_TITLE}>
      <span>{diamond}</span>
    </Tooltip>
  )
}

export default SavedStateDiamondWrapper
