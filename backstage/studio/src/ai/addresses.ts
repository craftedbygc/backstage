import type Project from '@unseenco/backstage/projects/Project'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import {val} from '@unseenco/backstage/dataverse'
import {STUDIO_PROJECT_ID} from '@unseenco/backstage/studio/remoteVersions/versionedProjects'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import type {
  ObjectAddressKey,
  SheetInstanceId,
} from '@unseenco/backstage-shared/utils/ids'
import {AiToolError, didYouMean} from './errors'

/** Separator of the string form of an object address. */
export const ADDRESS_SEPARATOR = '::'

const DEFAULT_INSTANCE = 'default' as SheetInstanceId

/** Sheets Studio adds for its extensions are not the person's content. */
function isExtensionSheetId(sheetId: string): boolean {
  return /^Extension[: ]/.test(sheetId)
}

export type ObjectAddressArg =
  | string
  | {
      projectId: string
      sheetId: string
      sheetInstanceId?: string
      objectKey: string
    }

type ResolvedObject = {
  project: Project
  sheet: Sheet
  obj: SheetObject
  /** String form of the address, as tools return it. */
  id: string
}

export function getUserProjects(studio: Studio): Project[] {
  const projects = val(studio.projectsP)
  return Object.values(projects).filter(
    (p): p is Project => !!p && p.address.projectId !== STUDIO_PROJECT_ID,
  )
}

export function getUserSheetIds(project: Project): string[] {
  return Object.keys(val(project.sheetTemplatesP)).filter(
    (id) => !isExtensionSheetId(id),
  )
}

export function getSheetInstances(project: Project, sheetId: string): Sheet[] {
  const template = val(project.sheetTemplatesP)[sheetId]
  if (!template) return []
  return template.getInstances()
}

/** Objects of a sheet that the person sees in the outline's object list. */
export function getUserObjects(sheet: Sheet): SheetObject[] {
  return sheet
    .getObjects()
    .filter((o) => !isSheetPropsObjectKey(o.address.objectKey))
}

export function objectId(obj: SheetObject): string {
  const {projectId, sheetId, sheetInstanceId, objectKey} = obj.address
  const parts =
    sheetInstanceId === DEFAULT_INSTANCE
      ? [projectId, sheetId, objectKey]
      : [projectId, sheetId, sheetInstanceId, objectKey]
  return parts.join(ADDRESS_SEPARATOR)
}

/** Exact match first, then a unique case-insensitive one. */
function findName(wanted: string, names: string[]): string | undefined {
  if (names.includes(wanted)) return wanted
  const lower = wanted.toLowerCase()
  const matches = names.filter((n) => n.toLowerCase() === lower)
  return matches.length === 1 ? matches[0] : undefined
}

export function resolveProject(
  studio: Studio,
  projectId: string,
  path = 'projectId',
): Project {
  const projects = getUserProjects(studio)
  const ids = projects.map((p) => p.address.projectId as string)
  const found = findName(projectId, ids)
  if (found === undefined) {
    throw new AiToolError(
      'PROJECT_NOT_FOUND',
      `No project "${projectId}" on this page`,
      {
        path,
        hint:
          ids.length === 0
            ? 'There are no projects on this page.'
            : didYouMean(projectId, ids),
      },
    )
  }
  return projects[ids.indexOf(found)]
}

/** The sheet's id, defaulting to the only sheet of the project. */
function resolveSheetId(
  project: Project,
  sheetId: string | undefined,
  path = 'sheetId',
): string {
  const ids = getUserSheetIds(project)
  if (sheetId === undefined) {
    if (ids.length === 1) return ids[0]
    throw new AiToolError(
      'INVALID_ARGS',
      `Project "${project.address.projectId}" has ${ids.length} sheets; say which one`,
      {
        path,
        hint:
          ids.length > 0
            ? `Sheets: ${ids.map((i) => JSON.stringify(i)).join(', ')}`
            : undefined,
      },
    )
  }
  const found = findName(sheetId, ids)
  if (found === undefined) {
    throw new AiToolError(
      'SHEET_NOT_FOUND',
      `No sheet "${sheetId}" in project "${project.address.projectId}"`,
      {path, hint: didYouMean(sheetId, ids)},
    )
  }
  return found
}

/** A sheet instance: the given one, or the default one, or the first. */
export function resolveSheet(
  project: Project,
  sheetId: string | undefined,
  instanceId?: string,
  path = 'sheetId',
): Sheet {
  const id = resolveSheetId(project, sheetId, path)
  const instances = getSheetInstances(project, id)
  if (instanceId !== undefined) {
    const found = findName(
      instanceId,
      instances.map((s) => s.address.sheetInstanceId as string),
    )
    const inst = instances.find((s) => s.address.sheetInstanceId === found)
    if (!inst) {
      throw new AiToolError(
        'SHEET_NOT_FOUND',
        `Sheet "${id}" has no instance "${instanceId}"`,
        {
          path,
          hint: didYouMean(
            instanceId,
            instances.map((s) => s.address.sheetInstanceId as string),
          ),
        },
      )
    }
    return inst
  }
  const inst =
    instances.find((s) => s.address.sheetInstanceId === DEFAULT_INSTANCE) ??
    instances[0]
  if (!inst) {
    throw new AiToolError('SHEET_NOT_FOUND', `Sheet "${id}" is not loaded`, {
      path,
    })
  }
  return inst
}

function parseObjectAddress(
  arg: ObjectAddressArg,
  path = 'object',
): {
  projectId: string
  sheetId: string
  sheetInstanceId?: string
  objectKey: string
} {
  if (typeof arg !== 'string') return arg
  const parts = arg.split(ADDRESS_SEPARATOR)
  if (parts.length === 3) {
    return {projectId: parts[0], sheetId: parts[1], objectKey: parts[2]}
  }
  if (parts.length === 4) {
    return {
      projectId: parts[0],
      sheetId: parts[1],
      sheetInstanceId: parts[2],
      objectKey: parts[3],
    }
  }
  throw new AiToolError('INVALID_ARGS', `Can't read object address "${arg}"`, {
    path,
    hint: 'Use the `id` a read tool returned, "projectId::sheetId::objectKey", or {projectId, sheetId, objectKey}.',
  })
}

/** A sheet on a clip tool, for its clips of other sheets: no `objectKey`. */
export type ClipHostArg =
  | ObjectAddressArg
  | {projectId: string; sheetId: string; sheetInstanceId?: string}

const sheetClipsId = (sheet: Sheet): string =>
  [sheet.address.projectId, sheet.address.sheetId].join(ADDRESS_SEPARATOR)

/** What clips are on: an object, or a sheet as a whole. */
export function resolveClipHost(
  studio: Studio,
  arg: ClipHostArg,
  path = 'object',
): ResolvedObject {
  let addr: {projectId: string; sheetId: string; sheetInstanceId?: string}
  if (typeof arg === 'string') {
    const parts = arg.split(ADDRESS_SEPARATOR)
    if (parts.length !== 2) return resolveObject(studio, arg, path)
    addr = {projectId: parts[0], sheetId: parts[1]}
  } else {
    if ('objectKey' in arg) return resolveObject(studio, arg, path)
    addr = arg
  }
  const project = resolveProject(studio, addr.projectId, path)
  const sheet = resolveSheet(project, addr.sheetId, addr.sheetInstanceId, path)
  return {
    project,
    sheet,
    obj: sheet.getWholeSheetObject()!,
    id: sheetClipsId(sheet),
  }
}

export function resolveObject(
  studio: Studio,
  arg: ObjectAddressArg,
  path = 'object',
): ResolvedObject {
  const addr = parseObjectAddress(arg, path)
  const project = resolveProject(studio, addr.projectId, path)
  const sheetId = resolveSheetId(project, addr.sheetId, path)
  const instances = getSheetInstances(project, sheetId)

  const candidates =
    addr.sheetInstanceId !== undefined
      ? [resolveSheet(project, sheetId, addr.sheetInstanceId, path)]
      : [
          ...instances.filter(
            (s) => s.address.sheetInstanceId === DEFAULT_INSTANCE,
          ),
          ...instances.filter(
            (s) => s.address.sheetInstanceId !== DEFAULT_INSTANCE,
          ),
        ]

  for (const sheet of candidates) {
    const keys = getUserObjects(sheet).map((o) => o.address.objectKey as string)
    const key = findName(addr.objectKey, keys)
    if (key !== undefined) {
      const obj = sheet.getObject(key as ObjectAddressKey)!
      return {project, sheet, obj, id: objectId(obj)}
    }
  }

  const allKeys = [
    ...new Set(
      candidates.flatMap((s) =>
        getUserObjects(s).map((o) => o.address.objectKey as string),
      ),
    ),
  ]
  throw new AiToolError(
    'OBJECT_NOT_FOUND',
    `No object "${addr.objectKey}" in sheet "${sheetId}"`,
    {path, hint: didYouMean(addr.objectKey, allKeys)},
  )
}
