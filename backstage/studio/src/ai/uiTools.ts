// UI tools act at once and are not part of a preview.

import type {Studio} from '@unseenco/backstage/studio/Studio'
import {getStudioSequence} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {isSheetInPageMode} from '@unseenco/backstage/studio/sheets/sheetSequenceMode'
import {resolveObject, resolveProject, resolveSheet} from './addresses'
import type {ObjectAddressArg} from './addresses'
import {AiToolError} from './errors'
import type {Json} from './props'

function sheetOf(studio: Studio, args: {projectId: string; sheetId?: string}) {
  return resolveSheet(resolveProject(studio, args.projectId), args.sheetId)
}

export function select(
  studio: Studio,
  args: {objects: ObjectAddressArg[]},
): Json {
  const resolved = args.objects.map((o, i) =>
    resolveObject(studio, o, `objects.${i}`),
  )
  studio.transaction(({stateEditors}) => {
    if (resolved.length === 0) {
      stateEditors.studio.historic.panels.outline.selection.unset()
    } else {
      stateEditors.studio.historic.panels.outline.selection.set(
        resolved.map((r) => r.obj),
      )
    }
  })
  return {selected: resolved.map((r) => r.id)}
}

export function play(
  studio: Studio,
  args: {projectId: string; sheetId?: string; range?: number[]},
): Json {
  const sheet = sheetOf(studio, args)
  const seq = getStudioSequence(sheet)
  let range: [number, number] | undefined
  if (args.range) {
    const [from, to] = args.range
    if (to <= from || to > seq.length + 1e-9) {
      throw new AiToolError(
        'OUT_OF_RANGE',
        `range must be [from, to] with from < to <= ${seq.length}`,
        {path: 'range'},
      )
    }
    range = [from, to]
  }
  if (isSheetInPageMode(sheet)) {
    throw new AiToolError(
      'UNSUPPORTED',
      `Sheet "${sheet.address.sheetId}" is driven by page scroll; use scrub instead`,
    )
  }
  void seq
    .play({iterationCount: 1, range: range ?? [0, seq.length]}, studio.ticker)
    .catch(() => {})
  return {playing: true, sheetId: sheet.address.sheetId as string}
}

export function pause(
  studio: Studio,
  args: {projectId: string; sheetId?: string},
): Json {
  const sheet = sheetOf(studio, args)
  const seq = getStudioSequence(sheet)
  seq.pause()
  return {paused: true, position: Math.round(seq.position * 1000) / 1000}
}

export function scrub(
  studio: Studio,
  args: {projectId: string; sheetId?: string; time: number},
): Json {
  const sheet = sheetOf(studio, args)
  const seq = getStudioSequence(sheet)
  if (args.time > seq.length + 1e-9) {
    throw new AiToolError(
      'OUT_OF_RANGE',
      `${args.time}s is past the end of the sequence (${seq.length}s)`,
      {path: 'time'},
    )
  }
  seq.position = args.time
  return {position: Math.round(seq.position * 1000) / 1000}
}
