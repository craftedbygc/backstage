/** Checks on request bodies that more than one route makes. */
import {formatStateProblems, validateProjectState} from './validateState'

/** The body as text, or `undefined` when it is over `maxBytes`. */
export async function readLimitedText(
  request: Request,
  maxBytes: number,
): Promise<string | undefined> {
  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > maxBytes) return undefined
  const text = await request.text()
  return Buffer.byteLength(text, 'utf8') > maxBytes ? undefined : text
}

/**
 * Why `state` can't be saved, listing the first problems, or `undefined` when
 * it is a valid project state. `subject` names it in the message.
 */
export function projectStateProblem(
  state: unknown,
  subject: string,
): string | undefined {
  const validation = validateProjectState(state)
  if (validation.ok) return undefined
  const shown = validation.errors.slice(0, 10)
  const more = validation.errors.length - shown.length
  return (
    `${subject} is not a valid Backstage project state:\n${formatStateProblems(
      shown,
    )}` + (more > 0 ? `\n…and ${more} more` : '')
  )
}
