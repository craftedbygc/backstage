/**
 * Local versions: named copies of a project's state, kept as JSON files under
 * the config file's folder. The layout follows the versions server's file
 * storage:
 *
 * ```
 * .backstage/versions/<project folder>/<versionId>.json        meta
 *                                     /<versionId>.body.json   {state, baseState}
 * ```
 *
 * Everything here is synchronous, so two requests in one process can't
 * interleave their reads and writes.
 */
import fs from 'fs'
import path from 'path'
import {createHash, randomBytes} from 'crypto'
import type {
  OnDiskStateLike,
  RemoteVersionMeta,
} from '@unseenco/backstage-shared/versionsProtocol'
import {writeFileAtomic} from './atomicWrite'
import {DEV_SERVER_DATA_DIR, ensureDataDir, folderNameFor} from './backups'

/** Deleted versions can be restored for this many days, then they're removed. */
export const VERSION_RESTORE_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** Version ids are checked against this before they get near a path. */
export const VERSION_ID = /^[0-9A-Z]{26}$/

/** A version's meta as it is on disk. */
export type VersionRecord = RemoteVersionMeta & {deletedAt?: string}

export type VersionBody = {
  state: OnDiskStateLike
  baseState: OnDiskStateLike
}

// Crockford base32, as in ULIDs: no I, L, O or U.
const BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

let lastTime = -1
let lastRandom: number[] = []

/**
 * A ULID: 10 characters of millisecond time, then 16 random ones. Ids made by
 * this process sort in creation order, even within a millisecond.
 */
export function newVersionId(now: number): string {
  if (now <= lastTime) {
    now = lastTime
    // Add one to the random part, as a base32 number.
    let i = lastRandom.length - 1
    while (i >= 0 && lastRandom[i] === 31) lastRandom[i--] = 0
    if (i >= 0) lastRandom[i]++
  } else {
    lastRandom = Array.from(randomBytes(16), (b) => b & 31)
  }
  lastTime = now

  let time = ''
  for (let i = 0, t = now; i < 10; i++, t = Math.floor(t / 32)) {
    time = BASE32[t % 32] + time
  }
  return time + lastRandom.map((d) => BASE32[d]).join('')
}

/**
 * Where a project's versions are kept. The readable part of the name can be
 * the same for two ids, so a hash of the id keeps their folders apart.
 */
export function versionsDirFor(root: string, projectId: string): string {
  const hash = createHash('sha256').update(projectId).digest('hex').slice(0, 12)
  return path.join(
    root,
    DEV_SERVER_DATA_DIR,
    'versions',
    `${folderNameFor(projectId).slice(0, 60)}-${hash}`,
  )
}

function fileFor(dir: string, id: string, suffix: '.json' | '.body.json') {
  if (!VERSION_ID.test(id)) throw new Error(`Invalid version id: ${id}`)
  return path.join(dir, id + suffix)
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

/** Whether a meta file holds everything a list row needs. */
function isRecordOf(value: unknown, id: string): value is VersionRecord {
  if (!isObject(value) || value.id !== id) return false
  const strings = [
    'site',
    'projectId',
    'label',
    'createdAt',
    'updatedAt',
    'revision',
    'definitionVersion',
    'status',
  ]
  return (
    strings.every((key) => typeof value[key] === 'string') &&
    isObject(value.author) &&
    typeof value.author.name === 'string' &&
    isObject(value.source) &&
    isObject(value.summary) &&
    Array.isArray(value.summary.sheets)
  )
}

/** Damaged files already reported, so polling doesn't repeat the warning. */
const reported = new Set<string>()

function reportDamaged(file: string, why: string) {
  if (reported.has(file)) return
  reported.add(file)
  console.warn(`Backstage dev server: skipping ${file}: ${why}`)
}

/** The file's JSON, or `undefined` when it is missing or unreadable. */
function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
      reportDamaged(file, (e as Error).message)
    }
    return undefined
  }
}

/** One version's meta, deleted or not. */
export function readVersionRecord(
  dir: string,
  id: string,
): VersionRecord | undefined {
  const file = fileFor(dir, id, '.json')
  const value = readJson(file)
  if (value === undefined) return undefined
  if (isRecordOf(value, id)) return value
  reportDamaged(file, 'it is missing fields.')
  return undefined
}

export function readVersionBody(
  dir: string,
  id: string,
): VersionBody | undefined {
  const file = fileFor(dir, id, '.body.json')
  const value = readJson(file)
  if (value === undefined) return undefined
  if (isObject(value) && isObject(value.state) && isObject(value.baseState)) {
    return value as VersionBody
  }
  reportDamaged(file, 'it is missing the state.')
  return undefined
}

/** Every readable version, newest first, deleted ones included. */
export function readVersionRecords(dir: string): VersionRecord[] {
  let names: string[]
  try {
    names = fs.readdirSync(dir)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw e
  }
  return names
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .filter((id) => VERSION_ID.test(id))
    .sort()
    .reverse()
    .map((id) => readVersionRecord(dir, id))
    .filter((record): record is VersionRecord => record !== undefined)
}

export function writeVersionRecord(dir: string, record: VersionRecord) {
  writeFileAtomic(fileFor(dir, record.id, '.json'), JSON.stringify(record))
}

/** Saves a new version of the project whose folder is `dir`, under `root`. */
export function createVersion(
  root: string,
  dir: string,
  record: VersionRecord,
  body: VersionBody,
) {
  ensureDataDir(root)
  const bodyFile = fileFor(dir, record.id, '.body.json')
  // Body first: a meta file without its body would list a broken version.
  writeFileAtomic(bodyFile, JSON.stringify(body))
  try {
    writeVersionRecord(dir, record)
  } catch (e) {
    fs.rmSync(bodyFile, {force: true})
    throw e
  }
}

/** Whether a deleted version is past the time it can be restored in. */
export function isExpired(record: VersionRecord, now: Date): boolean {
  return (
    record.deletedAt !== undefined &&
    now.getTime() - Date.parse(record.deletedAt) > VERSION_RESTORE_DAYS * DAY_MS
  )
}

/** Removes for good the versions deleted too long ago to restore. */
export function purgeExpiredVersions(dir: string, now: Date) {
  for (const record of readVersionRecords(dir)) {
    if (!isExpired(record, now)) continue
    // Meta first, so a half-removed version is never listed.
    fs.rmSync(fileFor(dir, record.id, '.json'), {force: true})
    fs.rmSync(fileFor(dir, record.id, '.body.json'), {force: true})
  }
}
