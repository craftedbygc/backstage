import type {PropTypeConfig_Path} from '@unseenco/backstage/propTypes'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {MIXED} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import React from 'react'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'

export const summaryOfPath = ({points, closed}: PathValue): string =>
  `${points.length} points${closed && points.length > 2 ? ', closed' : ''}`

/** All that Studio Lite shows of a path, which it can't play. */
export function PathSummary({
  value,
  mixed,
}: ISimplePropEditorReactProps<PropTypeConfig_Path>) {
  return <span>{mixed ? MIXED : summaryOfPath(value)}</span>
}
