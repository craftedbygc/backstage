import {pointerToPrism, val} from '@unseenco/backstage/dataverse'
import {notify} from '@unseenco/backstage-shared/notify'
import {
  listSequenceClipSourceTracks,
  sequenceClipRange,
  sequenceClipSourceExtent,
} from '@unseenco/backstage-shared/sequence/sequenceClips'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {
  describeClipUses,
  labelOfClipSource,
  listClipUses,
  pluralClips,
} from './clipModel'
import type {ClipUse, SheetsById} from './clipModel'

type CutSource = {
  label: string
  /** `gone`: nothing is left to play. `cut`: some of what clips play is. */
  kind: 'gone' | 'cut'
  uses: ClipUse[]
}

/**
 * The animations that lost keyframes which clips play, from one state of a
 * project's sheets to the next. Moving a keyframe or adding one isn't a loss.
 */
export function findCutClipSources(
  prev: SheetsById,
  next: SheetsById,
): CutSource[] {
  const bySource = new Map<string, ClipUse[]>()
  for (const use of listClipUses(next)) {
    const {sheetId} = use.clip.source
    if (prev[sheetId] === next[sheetId]) continue
    const label = labelOfClipSource(use.clip.source)
    bySource.set(label, [...(bySource.get(label) ?? []), use])
  }

  return [...bySource].flatMap(([label, uses]): CutSource[] => {
    const {source} = uses[0].clip
    const before = listSequenceClipSourceTracks(prev[source.sheetId], source)
    const after = listSequenceClipSourceTracks(next[source.sheetId], source)
    if (before.length === 0) return []
    if (after.length === 0) return [{label, kind: 'gone', uses}]

    const lostProp = before.some(
      ({encodedPath}) => !after.some((t) => t.encodedPath === encodedPath),
    )
    if (lostProp) return [{label, kind: 'cut', uses}]

    const from = sequenceClipSourceExtent(before, source)
    const to = sequenceClipSourceExtent(after, source)
    const cut = uses.filter(({clip}) => {
      const range = sequenceClipRange(clip, before)
      return (
        (to.to < from.to && range.to > to.to) ||
        (to.from > from.from && range.from < to.from)
      )
    })
    return cut.length > 0 ? [{label, kind: 'cut', uses: cut}] : []
  })
}

function warn({label, kind, uses}: CutSource) {
  const clips = pluralClips(uses.length)
  const where = describeClipUses(uses)
  if (kind === 'gone') {
    notify.warning(
      `${clips} without animation`,
      `**${label}** has no keyframes any more, so nothing plays in ${where}. Undo to bring it back.`,
    )
  } else {
    notify.warning(
      `${label} is used by ${clips}`,
      `Some of the animation was removed, which also changed ${where}. Undo to bring it back.`,
    )
  }
}

/** Warns when an edit removes animation that clips play. Returns how to stop. */
export function startClipSourceWarnings(): () => void {
  if (isBackstageLiteStudio()) return () => {}
  const studio = getStudio()
  // Only what is saved: not while something is being dragged.
  const projectsP = studio.atomP.$persistent.historic.innerState.coreByProject
  let last = val(projectsP)
  return pointerToPrism(projectsP).onChange(studio.ticker, (next) => {
    const prev = last
    last = next
    for (const [projectId, project] of Object.entries(next)) {
      const before = prev[projectId as ProjectId]
      if (!before || before === project) continue
      findCutClipSources(before.sheetsById, project.sheetsById).forEach(warn)
    }
  })
}
