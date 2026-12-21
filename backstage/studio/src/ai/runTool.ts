import getStudio from '@unseenco/backstage/studio/getStudio'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {
  planAnimateProp,
  planClearAnimation,
  planDeleteKeyframes,
  planSetEasing,
  planSetSequenceLength,
  planSetStatic,
  planShiftKeyframes,
} from './editTools'
import type {PlannedEdit} from './editTools'
import {AiToolError, didYouMean} from './errors'
import type {AiToolErrorJson} from './errors'
import {getAiPreviewSession} from './previewSession'
import type {Json} from './props'
import {
  describeObject,
  describeProject,
  findProps,
  getTrack,
  listProjects,
  sampleValues,
} from './readTools'
import {AI_TOOL_NAMES, getAiToolDefinition} from './toolDefinitions'
import type {AiToolName} from './toolDefinitions'
import {pause, play, scrub, select} from './uiTools'
import {validateJsonSchema} from './validateJsonSchema'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'

export type AiToolResult =
  | {ok: true; result: Json}
  | {ok: false; error: AiToolErrorJson}

const PREVIEW_NOTE =
  'This is a preview: the person sees it in Studio, and nothing is applied until they click Apply there. Tell them to Apply or Discard when you are done. Further edits join this preview.'

/** The AI tools need Studio's sequencer, which Studio Lite doesn't have. */
export function isAiActionLayerAvailable(): boolean {
  return !isBackstageLiteStudio()
}

// Arguments have been validated against the tool's JSON Schema before they
// reach these functions, so the casts below only narrow what is known.
type Args = $IntentionalAny

function editResult(studio: Studio, edit: PlannedEdit): Json {
  const session = getAiPreviewSession(studio)
  session.add(edit)
  const preview = session.preview()
  return {
    edit: edit.summary,
    destructive: edit.destructive,
    preview: {
      pendingEdits: preview.edits.length,
      summary: preview.summary,
    },
    note: PREVIEW_NOTE,
  }
}

function dispatch(studio: Studio, name: AiToolName, args: Args): Json {
  switch (name) {
    case 'listProjects':
      return listProjects(studio)
    case 'describeProject':
      return describeProject(studio, args)
    case 'describeObject':
      return describeObject(studio, args)
    case 'findProps':
      return findProps(studio, args)
    case 'getTrack':
      return getTrack(studio, args)
    case 'sampleValues':
      return sampleValues(studio, args)
    case 'setStatic':
      return editResult(studio, planSetStatic(studio, args))
    case 'animateProp':
      return editResult(studio, planAnimateProp(studio, args))
    case 'setEasing':
      return editResult(studio, planSetEasing(studio, args))
    case 'shiftKeyframes':
      return editResult(studio, planShiftKeyframes(studio, args))
    case 'deleteKeyframes':
      return editResult(studio, planDeleteKeyframes(studio, args))
    case 'setSequenceLength':
      return editResult(studio, planSetSequenceLength(studio, args))
    case 'clearAnimation':
      return editResult(studio, planClearAnimation(studio, args))
    case 'select':
      return select(studio, args)
    case 'play':
      return play(studio, args)
    case 'pause':
      return pause(studio, args)
    case 'scrub':
      return scrub(studio, args)
    case 'getPreview':
      return getAiPreviewSession(studio).preview() as unknown as Json
    case 'discardPreview': {
      const discarded = getAiPreviewSession(studio).discard()
      return {discarded}
    }
    default: {
      const exhaustive: never = name
      return exhaustive
    }
  }
}

/**
 * Runs an AI tool by name with JSON arguments: checks the arguments against
 * the tool's schema, runs it, and returns a result or a structured error.
 * Never throws.
 */
export function runToolSync(
  name: string,
  args: unknown,
  opts: {studio?: Studio} = {},
): AiToolResult {
  try {
    const def = getAiToolDefinition(name)
    if (!def) {
      throw new AiToolError('UNKNOWN_TOOL', `No tool "${name}"`, {
        hint: didYouMean(name, [...AI_TOOL_NAMES]),
      })
    }
    if (!isAiActionLayerAvailable()) {
      throw new AiToolError(
        'NOT_AVAILABLE',
        'Studio Lite has no sequencer, so the Backstage tools are off on this page',
      )
    }
    const studio = opts.studio ?? getStudio()
    if (!studio) {
      throw new AiToolError(
        'NOT_AVAILABLE',
        'Studio is not running on this page',
      )
    }
    const input = args === undefined || args === null ? {} : args
    const violation = validateJsonSchema(def.inputSchema, input)
    if (violation) {
      throw new AiToolError('INVALID_ARGS', violation.message, {
        path: violation.path || undefined,
      })
    }
    return {ok: true, result: dispatch(studio, def.name, input)}
  } catch (err) {
    if (err instanceof AiToolError) return {ok: false, error: err.toJSON()}
    return {
      ok: false,
      error: {
        code: 'INTERNAL',
        message: err instanceof Error ? err.message : String(err),
      },
    }
  }
}

/** Async form of runToolSync, for transports. */
export async function runTool(
  name: string,
  args: unknown,
  opts: {studio?: Studio} = {},
): Promise<AiToolResult> {
  return runToolSync(name, args, opts)
}
