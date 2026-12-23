import getStudio from '@unseenco/backstage/studio/getStudio'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {
  planAddClip,
  planAnimateProp,
  planClearAnimation,
  planDeleteKeyframes,
  planRemoveClip,
  planSetEasing,
  planSetSequenceLength,
  planSetStatic,
  planShiftKeyframes,
  planUpdateClip,
  withClipUses,
} from './editTools'
import type {PlannedEdit} from './editTools'
import {AiToolError, didYouMean} from './errors'
import type {AiToolErrorJson} from './errors'
import {resolveObject, resolveProject} from './addresses'
import {getAiPreviewSession} from './previewSession'
import {previewState} from '@unseenco/backstage/studio/remoteVersions/preview'
import type {Json} from './props'
import {
  describeObject,
  describeProject,
  findProps,
  getTrack,
  listProjects,
  sampleValues,
} from './readTools'
import {screenshot} from './screenshot'
import {withPageDrawing} from '@unseenco/backstage/studio/UI/coveredPage'
import {AI_TOOL_NAMES, getAiToolDefinition} from './toolDefinitions'
import type {AiToolName} from './toolDefinitions'
import {pause, play, scrub, select, showVariant} from './uiTools'
import {validateJsonSchema} from './validateJsonSchema'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'

export type AiToolResult =
  {ok: true; result: Json} | {ok: false; error: AiToolErrorJson}

const PREVIEW_NOTE =
  'This is a preview: the person sees it in Studio, and nothing is applied until they click Apply there. Tell them to Apply or Discard when you are done. Further edits join this preview. They can keep editing meanwhile, and keep their own edits either way.'

const EDIT_TOOLS = new Set<AiToolName>([
  'setStatic',
  'animateProp',
  'setEasing',
  'shiftKeyframes',
  'deleteKeyframes',
  'setSequenceLength',
  'clearAnimation',
  'addClip',
  'updateClip',
  'removeClip',
])

/**
 * Tools about animation, which Studio Lite doesn't have, and what to use
 * there instead. The MCP servers list every tool whichever tab is open, so an
 * agent can call these on a Lite page.
 */
const SEQUENCE_TOOLS = {
  getTrack: 'Use describeObject to read a prop.',
  sampleValues: 'Values never change over time: use describeObject.',
  animateProp: 'Use setStatic to set a prop.',
  setEasing: 'Use setStatic to set a prop.',
  shiftKeyframes: 'Use setStatic to set a prop.',
  deleteKeyframes: 'Use setStatic to set a prop.',
  setSequenceLength: 'Use setStatic to set a prop.',
  clearAnimation: 'Every prop is static already: use setStatic.',
  addClip: 'Use setStatic to set a prop.',
  updateClip: 'Use setStatic to set a prop.',
  removeClip: 'Use setStatic to set a prop.',
  play: 'There is nothing to play.',
  pause: 'There is nothing to pause.',
  scrub: 'There is no playhead to move.',
} satisfies Partial<Record<AiToolName, string>>

type SequenceToolName = keyof typeof SEQUENCE_TOOLS

function assertNotSequenceToolInLite(name: AiToolName) {
  const instead = (SEQUENCE_TOOLS as Partial<Record<AiToolName, string>>)[name]
  if (instead === undefined || !isBackstageLiteStudio()) return
  throw new AiToolError(
    'NOT_AVAILABLE',
    `This page uses Backstage Lite, which has static values only and no animation, so ${name} doesn't work here`,
    {
      hint: `${instead} If the person wants an animation, tell them it needs full Backstage.`,
    },
  )
}

// Arguments have been validated against the tool's JSON Schema before they
// reach these functions, so the casts below only narrow what is known.
type Args = $IntentionalAny

/**
 * A previewed version covers the project, so an edit would be planned on the
 * version's values and land, unseen, on the person's own state.
 */
function assertNoVersionPreview(studio: Studio, args: Args) {
  const current = previewState.get()
  if (current?.type !== 'previewing') return
  const projectId =
    args.projectId !== undefined
      ? resolveProject(studio, args.projectId).address.projectId
      : resolveObject(studio, args.object).project.address.projectId
  if (projectId !== current.projectId) return
  throw new AiToolError(
    'NOT_AVAILABLE',
    `A saved version of "${projectId}" is being previewed, so it can't be edited`,
    {
      hint: 'Ask the person to exit the version preview, or to choose to edit from that version, in Studio.',
    },
  )
}

function editResult(studio: Studio, edit: PlannedEdit): Json {
  const session = getAiPreviewSession(studio)
  const changed = session.add(edit)
  const preview = session.preview()
  const pending = {
    pendingEdits: preview.edits.length,
    summary: preview.summary,
  }
  if (!changed) {
    return {
      edit: edit.summary,
      changed: false,
      preview: pending,
      note: 'Studio already shows this, so nothing was added to the preview.',
    }
  }
  if (!session.hasPending) {
    return {
      edit: edit.summary,
      changed: true,
      preview: pending,
      note: "This took back your earlier edits, so nothing is pending: there's nothing to Apply or Discard.",
    }
  }
  return {
    edit: edit.summary,
    ...(edit.variant !== undefined && {variant: edit.variant}),
    destructive: edit.destructive,
    preview: pending,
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
    case 'setStatic':
      return editResult(studio, planSetStatic(studio, args))
    case 'select':
      return select(studio, args)
    case 'showVariant':
      return showVariant(studio, args)
    case 'screenshot':
      throw new AiToolError(
        'UNSUPPORTED',
        'screenshot waits for the page to draw: use the async runTool',
      )
    case 'getPreview':
      return getAiPreviewSession(studio).preview() as unknown as Json
    case 'discardPreview': {
      const discarded = getAiPreviewSession(studio).discard()
      return {discarded}
    }
    default:
      // Studio Lite never gets here: see `assertNotSequenceToolInLite`.
      return isBackstageLiteStudio()
        ? null
        : dispatchSequenceTool(studio, name, args)
  }
}

/** Runs the {@link SEQUENCE_TOOLS}. Studio Lite is built without it. */
function dispatchSequenceTool(
  studio: Studio,
  name: SequenceToolName,
  args: Args,
): Json {
  switch (name) {
    case 'getTrack':
      return getTrack(studio, args)
    case 'sampleValues':
      return sampleValues(studio, args)
    case 'animateProp':
      return editResult(
        studio,
        withClipUses(studio, args, planAnimateProp(studio, args)),
      )
    case 'setEasing':
      return editResult(
        studio,
        withClipUses(studio, args, planSetEasing(studio, args)),
      )
    case 'shiftKeyframes':
      return editResult(
        studio,
        withClipUses(studio, args, planShiftKeyframes(studio, args)),
      )
    case 'deleteKeyframes':
      return editResult(
        studio,
        withClipUses(studio, args, planDeleteKeyframes(studio, args)),
      )
    case 'setSequenceLength':
      return editResult(studio, planSetSequenceLength(studio, args))
    case 'clearAnimation':
      return editResult(
        studio,
        withClipUses(studio, args, planClearAnimation(studio, args)),
      )
    case 'addClip':
      return editResult(studio, planAddClip(studio, args))
    case 'updateClip':
      return editResult(studio, planUpdateClip(studio, args))
    case 'removeClip':
      return editResult(studio, planRemoveClip(studio, args))
    case 'play':
      return play(studio, args)
    case 'pause':
      return pause(studio, args)
    case 'scrub':
      return scrub(studio, args)
    default: {
      const exhaustive: never = name
      return exhaustive
    }
  }
}

/** Checks a call, and throws an AiToolError if it can't run. */
function prepareCall(
  name: string,
  args: unknown,
  opts: {studio?: Studio},
): {studio: Studio; name: AiToolName; input: Args} {
  const def = getAiToolDefinition(name)
  if (!def) {
    throw new AiToolError('UNKNOWN_TOOL', `No tool "${name}"`, {
      hint: didYouMean(name, [...AI_TOOL_NAMES]),
    })
  }
  assertNotSequenceToolInLite(def.name)
  const studio = opts.studio ?? getStudio()
  if (!studio) {
    throw new AiToolError('NOT_AVAILABLE', 'Studio is not running on this page')
  }
  const input = args === undefined || args === null ? {} : args
  const violation = validateJsonSchema(def.inputSchema, input)
  if (violation) {
    throw new AiToolError('INVALID_ARGS', violation.message, {
      path: violation.path || undefined,
    })
  }
  if (EDIT_TOOLS.has(def.name)) assertNoVersionPreview(studio, input)
  return {studio, name: def.name, input}
}

function toErrorResult(err: unknown): AiToolResult {
  if (err instanceof AiToolError) return {ok: false, error: err.toJSON()}
  return {
    ok: false,
    error: {
      code: 'INTERNAL',
      message: err instanceof Error ? err.message : String(err),
    },
  }
}

/**
 * Runs an AI tool by name with JSON arguments: checks the arguments against
 * the tool's schema, runs it, and returns a result or a structured error.
 * Never throws. Runs every tool but `screenshot`, which has to wait.
 */
export function runToolSync(
  name: string,
  args: unknown,
  opts: {studio?: Studio} = {},
): AiToolResult {
  try {
    const call = prepareCall(name, args, opts)
    return {ok: true, result: dispatch(call.studio, call.name, call.input)}
  } catch (err) {
    return toErrorResult(err)
  }
}

/** Runs any tool, for transports. Never throws. */
export async function runTool(
  name: string,
  args: unknown,
  opts: {studio?: Studio} = {},
): Promise<AiToolResult> {
  if (name !== 'screenshot') return runToolSync(name, args, opts)
  try {
    const {studio, input} = prepareCall(name, args, opts)
    return {
      ok: true,
      result: await withPageDrawing(() => screenshot(studio, input)),
    }
  } catch (err) {
    return toErrorResult(err)
  }
}
