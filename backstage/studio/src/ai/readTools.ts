import type Project from '@unseenco/backstage/projects/Project'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import {getOutlineSelection} from '@unseenco/backstage/studio/selectors'
import {
  isProject,
  isSheet,
  isSheetObject,
} from '@unseenco/backstage-shared/instanceTypes'
import {
  getSheetInstances,
  getUserObjects,
  getUserProjects,
  getUserSheetIds,
  objectId,
  resolveObject,
  resolveProject,
  resolveSheet,
} from './addresses'
import {val} from '@unseenco/backstage/dataverse'
import {
  getSharedPropLayer,
  getTemplatesSharing,
} from '@unseenco/backstage/studio/utils/sharedProps'
import {pathPropOf} from '@unseenco/backstage-shared/sequence/readPathToPlay'
import {isSheetClip} from '@unseenco/backstage-shared/sequence/sheetClips'
import {
  getClipProblem,
  getClipsOfObject as getAnimationClips,
  getClipsPlayingObject,
  getPropClipNote,
  labelOfAddress,
  readClipRange,
} from '@unseenco/backstage/studio/sequenceClips/clipModel'
import type {ObjectAddressArg} from './addresses'
import {describeBezier, describeTween} from './easing'
import {
  currentValue,
  getClipsOfObject,
  getTracksOfObject,
  requireKeyframes,
  sampleValue,
  sequenceField,
  shownVariant,
  sequenceInfo,
} from './model'
import {easePresets} from '@unseenco/backstage/studio/easing/easePresets'
import {isAnimatedInLite} from '@unseenco/backstage/studio/utils/liteAnimatedProps'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {pathTimes} from './pathProps'
import type {Json} from './props'
import {
  dotted,
  isLeafProp,
  propSchema,
  resolvePropPath,
  toJsonSafe,
  walkProps,
} from './props'

/** About 6000 tokens of JSON. Past it, describeProject summarises objects. */
const DESCRIBE_PROJECT_BUDGET_CHARS = 24000

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}

/** Says so when the page has no animation, so an agent doesn't try any. */
const liteField = (): {lite?: string} =>
  isBackstageLiteStudio()
    ? {
        lite: 'This page uses Backstage Lite: static values only, no animation. Edit props with setStatic; the keyframe, easing and playback tools do not work here.',
      }
    : {}

export function listProjects(studio: Studio): Json {
  return getUserProjects(studio).map((project) => {
    const sheets = getUserSheetIds(project).map((sheetId) => {
      const instances = getSheetInstances(project, sheetId)
      const main = instances[0]
      return {
        sheetId,
        instances: instances.map((s) => s.address.sheetInstanceId as string),
        objectCount: main ? getUserObjects(main).length : 0,
        ...(main ? sequenceField(main) : {sequence: null}),
      }
    })
    return {
      projectId: project.address.projectId as string,
      ...liteField(),
      objectCount: sheets.reduce((n, s) => n + s.objectCount, 0),
      sheets,
    }
  })
}

function describeProps(obj: SheetObject): Json[] {
  const tracks = getTracksOfObject(obj)
  const out: Json[] = []
  const sheetsById = val(obj.template.project.pointers.historic.sheetsById)
  const variant = shownVariant(obj.sheet)
  for (const {path, conf} of walkProps(obj.template.staticConfig)) {
    if (!isLeafProp(conf) && conf.type !== 'enum') continue
    const key = dotted(path)
    const entry: {[k: string]: Json} = {
      path: key,
      ...propSchema(conf),
      value: toJsonSafe(currentValue(obj, path)) ?? null,
    }
    const times = pathTimes(currentValue(obj, path))
    if (times) entry.pathTimes = times
    if (obj.template.isNonSequencablePropPath(path)) entry.animatable = false
    const clipNote = getPropClipNote(obj, path, variant)
    if (clipNote) entry.atPlayhead = clipNote.label
    if (isAnimatedInLite(obj, path, variant)) {
      entry.readOnly = 'Animated with keyframes, which need full Studio.'
    }
    const track = tracks.get(key)
    if (!track) {
      const layer = getSharedPropLayer(obj, path, sheetsById, variant)
      if (layer) entry.shared = layer === 'shared' ? true : 'overridden'
    }
    if (track) {
      const kfs = track.keyframes
      entry.animated =
        kfs === undefined
          ? {
              track:
                track.clipLibrary === 'animejs' ? 'animejsClip' : 'gsapClip',
            }
          : {
              keyframes: kfs.length,
              from: kfs.length > 0 ? round(kfs[0].position) : null,
              to: kfs.length > 0 ? round(kfs[kfs.length - 1].position) : null,
            }
    }
    out.push(entry)
  }
  return out
}

/** The other objects that show this one's shared values. */
function sharedField(obj: SheetObject): {sharedWith?: Json} {
  if (!val(obj.template.sharedLinkPointer)) return {}
  return {
    sharedWith: getTemplatesSharing(obj.template)
      .filter((t) => t !== obj.template)
      .map((t) => `${t.address.sheetId} / ${t.address.objectKey}`),
  }
}

/** `clips`, for an object that stands for a GSAP or Anime.js animation. */
function describeClips(obj: SheetObject): {clips?: Json} {
  const clips = getClipsOfObject(obj)
  if (clips.length === 0) return {}
  return {
    clips: clips.map(({clip}) => ({
      library: clip.library ?? 'gsap',
      start: round(clip.start),
      duration: round(clip.duration),
      ...(clip.cycleDuration ? {cycleDuration: round(clip.cycleDuration)} : {}),
      ease: clip.ease ? describeBezier(clip.ease) : 'linear',
    })),
  }
}

/**
 * `animationClips`: other animations this object plays. `playedByClips`: where
 * its own animation is played, which edits to it change too.
 */
function describeAnimationClips(obj: SheetObject): {
  animationClips?: Json
  playedByClips?: Json
} {
  const variant = shownVariant(obj.sheet)
  const clips = getAnimationClips(obj, variant)
  const uses = getClipsPlayingObject(obj.template.project, obj.address)
  return {
    ...(clips.length > 0 && {
      animationClips: clips.map((clip): Json => {
        const {source, start, duration, mode, cycleDuration} = clip.clip
        const {pathProp: _, ...from} = source
        const path = pathPropOf(source)
        const range = readClipRange(obj.template.project, clip.clip)
        const isSheet = isSheetClip(clip.clip)
        const problem = getClipProblem(obj, clip)
        return {
          clipId: clip.trackId as string,
          // As addClip takes it
          source: (isSheet
            ? {sheetId: source.sheetId}
            : {...from, ...(path && {path: dotted(path)})}) as Json,
          start: round(start),
          duration: round(duration),
          ...(isSheet ? {} : {mode: mode ?? 'replace'}),
          sourceStart: round(range.from),
          sourceEnd: round(range.to),
          ...(cycleDuration ? {cycleDuration: round(cycleDuration)} : {}),
          ...(problem ? {problem} : {}),
        }
      }),
    }),
    ...(uses.length > 0 && {
      playedByClips: uses.map(labelOfAddress),
    }),
  }
}

const allClipsFields = (obj: SheetObject): {[k: string]: Json} =>
  isBackstageLiteStudio()
    ? {}
    : {...describeClips(obj), ...describeAnimationClips(obj)}

function describeObjectJson(obj: SheetObject): {[k: string]: Json} {
  return {
    id: objectId(obj),
    objectKey: obj.address.objectKey as string,
    ...sharedField(obj),
    props: describeProps(obj),
    ...allClipsFields(obj),
  }
}

function summariseObject(obj: SheetObject): Json {
  const tracks = getTracksOfObject(obj)
  let propCount = 0
  for (const {conf} of walkProps(obj.template.staticConfig)) {
    if (isLeafProp(conf)) propCount++
  }
  return {
    id: objectId(obj),
    objectKey: obj.address.objectKey as string,
    ...sharedField(obj),
    propCount,
    animatedProps: [...tracks.keys()],
    ...allClipsFields(obj),
  }
}

function selectionIds(projectId: string): Json[] {
  const out: Json[] = []
  for (const item of getOutlineSelection()) {
    if (isSheetObject(item)) {
      if (item.address.projectId === projectId) out.push(objectId(item))
    } else if (isSheet(item)) {
      if (item.address.projectId === projectId) {
        out.push(`${item.address.projectId}::${item.address.sheetId}`)
      }
    } else if (isProject(item)) {
      if (item.address.projectId === projectId) out.push(projectId)
    }
  }
  return out
}

/** `sheetClips`: other sheets this one plays. `playedByClips`: where it is played. */
function sheetClipsField(sheet: Sheet): {[k: string]: Json} {
  if (!isBackstageLiteStudio()) {
    const {animationClips, playedByClips} = describeAnimationClips(
      sheet.getWholeSheetObject()!,
    )
    return {
      ...(animationClips !== undefined && {sheetClips: animationClips}),
      ...(playedByClips !== undefined && {playedByClips}),
    }
  }
  return {}
}

function describeSheet(sheet: Sheet, summarise: boolean): Json {
  const objects = getUserObjects(sheet)
  return {
    sheetId: sheet.address.sheetId as string,
    sheetInstanceId: sheet.address.sheetInstanceId as string,
    ...sequenceField(sheet),
    ...sheetClipsField(sheet),
    objects: objects.map((o) =>
      summarise ? summariseObject(o) : describeObjectJson(o),
    ),
  }
}

/** The project's own eases, for the `easing` arguments. */
function easePresetsField(): {[k: string]: Json} {
  const presets = isBackstageLiteStudio() ? [] : easePresets.getValue()
  if (presets.length === 0) return {}
  return {
    easePresets: Object.fromEntries(
      presets.map(({name, ease}) => [name, ease as Json]),
    ),
  }
}

export function describeProject(
  studio: Studio,
  args: {projectId: string; sheetId?: string},
  budgetChars = DESCRIBE_PROJECT_BUDGET_CHARS,
): Json {
  const project = resolveProject(studio, args.projectId)
  const sheets =
    args.sheetId !== undefined
      ? [resolveSheet(project, args.sheetId)]
      : getUserSheetIds(project).map((id) => resolveSheet(project, id))

  const build = (summarise: boolean): {[k: string]: Json} => ({
    projectId: project.address.projectId as string,
    ...liteField(),
    sheets: sheets.map((s) => describeSheet(s, summarise)),
    selection: selectionIds(project.address.projectId),
    ...easePresetsField(),
  })

  const full = build(false)
  if (JSON.stringify(full).length <= budgetChars) return full
  return {
    ...build(true),
    summarised: true,
    hint: 'This project is big, so objects are listed by name with their animated props. Use describeObject for one object in full, or findProps to search props.',
  }
}

export function describeObject(
  studio: Studio,
  args: {object: ObjectAddressArg},
): Json {
  const {obj, sheet} = resolveObject(studio, args.object)
  return {...describeObjectJson(obj), ...sequenceField(sheet)}
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'of',
  'on',
  'in',
  'to',
  'and',
  'my',
  'its',
  'for',
  'prop',
  'property',
])

// Plain words people use for common props.
const SYNONYMS: Record<string, string[]> = {
  strength: ['intensity', 'power', 'amount'],
  brightness: ['intensity', 'exposure', 'power'],
  bright: ['intensity', 'exposure'],
  intensity: ['strength', 'power'],
  fade: ['opacity', 'alpha'],
  transparency: ['opacity', 'alpha'],
  visibility: ['opacity', 'visible', 'alpha'],
  opacity: ['alpha'],
  alpha: ['opacity'],
  size: ['scale', 'width', 'height', 'radius'],
  scale: ['size'],
  rotation: ['rotate', 'rotationx', 'rotationy', 'rotationz', 'angle'],
  rotate: ['rotation', 'angle'],
  spin: ['rotation', 'rotate'],
  colour: ['color'],
  color: ['colour'],
  move: ['position', 'x', 'y', 'z', 'translate'],
  position: ['pos', 'translate'],
  blur: ['blur'],
}

function splitWords(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '')
}

export function findProps(
  studio: Studio,
  args: {query: string; type?: string; projectId?: string; limit?: number},
): Json {
  const queryWords = splitWords(args.query).filter((w) => !STOP_WORDS.has(w))
  const projects: Project[] =
    args.projectId !== undefined
      ? [resolveProject(studio, args.projectId)]
      : getUserProjects(studio)

  type Match = {score: number; entry: {[k: string]: Json}}
  const matches: Match[] = []

  for (const project of projects) {
    for (const sheetId of getUserSheetIds(project)) {
      const sheet = resolveSheet(project, sheetId)
      for (const obj of getUserObjects(sheet)) {
        const objectWords = splitWords(obj.address.objectKey)
        const tracks = getTracksOfObject(obj)
        for (const {path, conf} of walkProps(obj.template.staticConfig)) {
          if (!isLeafProp(conf)) continue
          if (args.type !== undefined && conf.type !== args.type) continue
          const propWords = [
            ...path.flatMap((p) => splitWords(p)),
            ...splitWords(conf.label ?? ''),
          ]
          let score = 0
          for (const q of queryWords) {
            if (propWords.includes(q)) score += 3
            else if (objectWords.includes(q)) score += 2
            else if ((SYNONYMS[q] ?? []).some((s) => propWords.includes(s))) {
              score += 2
            } else if (
              q.length >= 3 &&
              [...propWords, ...objectWords].some(
                (w) => w.startsWith(q) || q.startsWith(w),
              )
            ) {
              score += 1
            }
          }
          if (score === 0) continue
          const key = dotted(path)
          matches.push({
            score,
            entry: {
              object: objectId(obj),
              propPath: key,
              type: conf.type,
              ...(conf.label ? {label: conf.label} : {}),
              value: toJsonSafe(currentValue(obj, path)) ?? null,
              animated: tracks.has(key),
              score,
            },
          })
        }
      }
    }
  }

  matches.sort((a, b) => b.score - a.score)
  const limit = args.limit ?? 10
  return {
    matches: matches.slice(0, limit).map((m) => m.entry),
    ...(matches.length === 0
      ? {
          hint: 'Nothing matched. Try other words, or describeProject to see every prop.',
        }
      : {}),
  }
}

export function getTrack(
  studio: Studio,
  args: {object: ObjectAddressArg; propPath: string},
): Json {
  const {obj, sheet} = resolveObject(studio, args.object)
  const {path} = resolvePropPath(obj, args.propPath)
  const tracks = getTracksOfObject(obj)
  const base = {object: objectId(obj), propPath: dotted(path)}
  if (!tracks.has(dotted(path))) {
    return {
      ...base,
      animated: false,
      value: toJsonSafe(currentValue(obj, path)) ?? null,
    }
  }
  const kfs = requireKeyframes(obj, path)
  return {
    ...base,
    animated: true,
    sequenceLength: sequenceInfo(sheet).length,
    keyframes: kfs.map((kf, i) => ({
      id: kf.id as string,
      time: round(kf.position),
      value: toJsonSafe(kf.value) ?? null,
      easingToNext: (toJsonSafe(describeTween(kf, kfs[i + 1])) ?? null) as Json,
    })),
  }
}

export function sampleValues(
  studio: Studio,
  args: {object: ObjectAddressArg; propPaths: string[]; times: number[]},
): Json {
  const {obj} = resolveObject(studio, args.object)
  const values: {[k: string]: Json} = {}
  args.propPaths.forEach((propPath, i) => {
    const {path, conf} = resolvePropPath(obj, propPath, `propPaths.${i}`)
    values[dotted(path)] = args.times.map(
      (t) => toJsonSafe(sampleValue(obj, path, conf, t)) ?? null,
    )
  })
  return {object: objectId(obj), times: args.times, values}
}
