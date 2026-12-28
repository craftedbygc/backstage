/**
 * The `/versions/:projectId…` routes. The handler has already checked the
 * request (host, origin, header, token) and that the project is configured.
 */
import type {
  OnDiskStateLike,
  RemoteVersion,
  RemoteVersionMeta,
  VersionSource,
  VersionStatus,
  VersionSummary,
} from '@unseenco/backstage-shared/versionsProtocol'
import type {DevServerError} from './protocol'
import {projectStateProblem, readLimitedText} from './requestChecks'
import {
  VERSION_ID,
  createVersion,
  isExpired,
  newVersionId,
  purgeExpiredVersions,
  readVersionBody,
  readVersionRecord,
  readVersionRecords,
  versionsDirFor,
  writeVersionRecord,
} from './versionFiles'
import type {VersionRecord} from './versionFiles'

// The same as the versions protocol's, which this package can't import.
export const VERSION_STATUSES = ['open', 'merged', 'dismissed'] as const
export const VERSION_TEXT_LIMITS = {
  label: 120,
  note: 2000,
  authorName: 80,
  authorId: 200,
  sourceUrl: 2000,
  buildId: 200,
}

export type VersionsContext = {
  request: Request
  /** Folder the data folder is in. */
  root: string
  projectId: string
  /** What follows the project id in the route: `''`, `/:id` or `/:id/restore`. */
  rest: string
  maxBodyBytes: number
  now: () => Date
  json(status: number, body: unknown): Response
  fail(
    status: number,
    error: DevServerError['error'],
    message: string,
  ): Response
}

class RequestProblem extends Error {
  constructor(
    readonly status: number,
    readonly code: DevServerError['error'],
    message: string,
  ) {
    super(message)
  }
}

const badRequest = (message: string) =>
  new RequestProblem(400, 'bad-request', message)
const notFound = (message = 'No such version.') =>
  new RequestProblem(404, 'not-found', message)
const methodNotAllowed = (method: string) =>
  new RequestProblem(405, 'bad-request', `${method} isn't supported here.`)

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

/** A trimmed string of at most `max` characters; `undefined` when empty. */
function optionalText(
  value: unknown,
  field: string,
  max: number,
): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string')
    throw badRequest(`\`${field}\` must be a string.`)
  const trimmed = value.trim()
  if (trimmed.length > max)
    throw badRequest(`\`${field}\` is longer than ${max} characters.`)
  return trimmed || undefined
}

function requiredText(value: unknown, field: string, max: number): string {
  const text = optionalText(value, field, max)
  if (text === undefined)
    throw badRequest(`\`${field}\` must be a non-empty string.`)
  return text
}

function statusFrom(value: unknown): VersionStatus {
  if (!VERSION_STATUSES.includes(value as VersionStatus))
    throw badRequest(
      `\`status\` must be one of ${VERSION_STATUSES.join(', ')}.`,
    )
  return value as VersionStatus
}

function sourceFrom(value: unknown): VersionSource {
  if (value === undefined) return {env: 'dev'}
  if (!isObject(value) || (value.env !== 'remote' && value.env !== 'dev'))
    throw badRequest("`source.env` must be 'remote' or 'dev'.")
  const url = optionalText(
    value.url,
    'source.url',
    VERSION_TEXT_LIMITS.sourceUrl,
  )
  const buildId = optionalText(
    value.buildId,
    'source.buildId',
    VERSION_TEXT_LIMITS.buildId,
  )
  return {
    env: value.env,
    ...(url ? {url} : {}),
    ...(buildId ? {buildId} : {}),
  }
}

function summaryFrom(value: unknown, state: OnDiskStateLike): VersionSummary {
  if (value === undefined)
    return {changed: 0, sheets: Object.keys(state.sheetsById)}
  if (
    !isObject(value) ||
    !Number.isInteger(value.changed) ||
    (value.changed as number) < 0 ||
    !Array.isArray(value.sheets) ||
    value.sheets.length > 1000 ||
    !value.sheets.every((s) => typeof s === 'string' && s.length <= 200)
  )
    throw badRequest('`summary` must be `{changed: number, sheets: string[]}`.')
  return {changed: value.changed as number, sheets: value.sheets as string[]}
}

function authorFrom(value: unknown): RemoteVersionMeta['author'] {
  if (!isObject(value)) throw badRequest('`author` must be `{name}`.')
  const name = requiredText(
    value.name,
    'author.name',
    VERSION_TEXT_LIMITS.authorName,
  )
  const id = optionalText(value.id, 'author.id', VERSION_TEXT_LIMITS.authorId)
  return id ? {name, id} : {name}
}

/**
 * The state the version is compared with. Looser than `state`: a project made
 * in code with no state file has no revision yet.
 */
function baseStateFrom(value: unknown): OnDiskStateLike {
  if (
    !isObject(value) ||
    !isObject(value.sheetsById) ||
    !Array.isArray(value.revisionHistory) ||
    !value.revisionHistory.every((r) => typeof r === 'string') ||
    typeof value.definitionVersion !== 'string'
  )
    throw badRequest('`baseState` must be a project state (OnDiskState).')
  return value as OnDiskStateLike
}

/** The API's view of a stored version: `deletedAt` stays on the server. */
function metaOf(record: VersionRecord): RemoteVersionMeta {
  const {deletedAt: _deleted, ...meta} = record
  return meta
}

async function readJsonObject(
  ctx: VersionsContext,
): Promise<Record<string, unknown>> {
  const text = await readLimitedText(ctx.request, ctx.maxBodyBytes)
  if (text === undefined) {
    throw new RequestProblem(
      413,
      'too-large',
      `The request is larger than ${ctx.maxBodyBytes} bytes.`,
    )
  }
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    throw badRequest('The body must be JSON.')
  }
  if (!isObject(body)) throw badRequest('The body must be a JSON object.')
  return body
}

async function save(ctx: VersionsContext, dir: string): Promise<Response> {
  const body = await readJsonObject(ctx)
  const problem = projectStateProblem(body.state, '`state`')
  if (problem) throw badRequest(problem)
  const state = body.state as OnDiskStateLike
  const baseState = baseStateFrom(body.baseState)
  const note = optionalText(body.note, 'note', VERSION_TEXT_LIMITS.note)
  const baseRevision = baseState.revisionHistory[0]
  const now = ctx.now()
  const record: VersionRecord = {
    id: newVersionId(now.getTime()),
    site: '',
    projectId: ctx.projectId,
    label: requiredText(body.label, 'label', VERSION_TEXT_LIMITS.label),
    ...(note ? {note} : {}),
    author: authorFrom(body.author),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    source: sourceFrom(body.source),
    revision: state.revisionHistory[0],
    ...(baseRevision ? {baseRevision} : {}),
    definitionVersion: state.definitionVersion,
    summary: summaryFrom(body.summary, state),
    status: 'open',
  }
  createVersion(ctx.root, dir, record, {state, baseState})
  try {
    purgeExpiredVersions(dir, now)
  } catch (e) {
    console.warn(
      `Backstage dev server: couldn't remove old deleted versions: ${
        (e as Error).message
      }`,
    )
  }
  return ctx.json(201, {ok: true, version: metaOf(record)})
}

/** Writes `changes` over the version's meta and answers with the result. */
function update(
  ctx: VersionsContext,
  dir: string,
  record: VersionRecord,
  changes: Partial<VersionRecord>,
): Response {
  const next = {...record, ...changes, updatedAt: ctx.now().toISOString()}
  writeVersionRecord(dir, next)
  return ctx.json(200, {ok: true, version: metaOf(next)})
}

/** The record, unless it is missing or deleted. */
function liveRecord(dir: string, id: string): VersionRecord {
  const record = readVersionRecord(dir, id)
  if (!record || record.deletedAt) throw notFound()
  return record
}

async function patch(
  ctx: VersionsContext,
  dir: string,
  id: string,
): Promise<Response> {
  const body = await readJsonObject(ctx)
  const changes: Partial<VersionRecord> = {}
  if (body.label !== undefined)
    changes.label = requiredText(body.label, 'label', VERSION_TEXT_LIMITS.label)
  if (body.note !== undefined)
    changes.note = optionalText(body.note, 'note', VERSION_TEXT_LIMITS.note)
  if (body.status !== undefined) changes.status = statusFrom(body.status)
  // Read after the body has arrived, so another request's change isn't undone.
  // A cleared note is `undefined` here, which JSON leaves out.
  return update(ctx, dir, liveRecord(dir, id), changes)
}

function restore(ctx: VersionsContext, dir: string, id: string): Response {
  const record = readVersionRecord(dir, id)
  if (!record) throw notFound()
  if (!record.deletedAt)
    return ctx.json(200, {ok: true, version: metaOf(record)})
  if (isExpired(record, ctx.now()))
    throw notFound('That version was deleted too long ago to restore.')
  return update(ctx, dir, record, {deletedAt: undefined})
}

async function route(ctx: VersionsContext): Promise<Response> {
  const {method} = ctx.request
  const dir = versionsDirFor(ctx.root, ctx.projectId)

  if (ctx.rest === '') {
    if (method === 'POST') return save(ctx, dir)
    if (method !== 'GET') throw methodNotAllowed(method)
    const items = readVersionRecords(dir)
      .filter((record) => !record.deletedAt)
      .map(metaOf)
    return ctx.json(200, {ok: true, items})
  }

  const [, id, action, ...extra] = ctx.rest.split('/')
  if (extra.length || (action !== undefined && action !== 'restore')) {
    throw notFound('No such route.')
  }
  if (!VERSION_ID.test(id)) throw notFound()

  if (action === 'restore') {
    if (method !== 'POST') throw methodNotAllowed(method)
    return restore(ctx, dir, id)
  }
  if (method === 'PATCH') return patch(ctx, dir, id)

  const record = liveRecord(dir, id)
  if (method === 'GET') {
    const body = readVersionBody(dir, id)
    if (!body) throw notFound("That version's state is missing or damaged.")
    const version: RemoteVersion = {...metaOf(record), ...body}
    return ctx.json(200, {ok: true, version})
  }
  if (method === 'DELETE') {
    update(ctx, dir, record, {deletedAt: ctx.now().toISOString()})
    return ctx.json(200, {ok: true})
  }
  throw methodNotAllowed(method)
}

export async function handleVersionsRequest(
  ctx: VersionsContext,
): Promise<Response> {
  try {
    return await route(ctx)
  } catch (e) {
    if (e instanceof RequestProblem) {
      return ctx.fail(e.status, e.code, e.message)
    }
    return ctx.fail(500, 'write-failed', (e as Error).message)
  }
}
