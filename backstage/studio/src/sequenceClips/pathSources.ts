/** The paths (`types.path`) in a project that clips can move an object along. */
import type Project from '@unseenco/backstage/projects/Project'
import type {
  SequenceClipSource,
  SheetState_Historic,
} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {val} from '@unseenco/backstage/dataverse'
import {iteratePropType} from '@unseenco/backstage-shared/propTypes/utils'
import {isPathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import {
  pathPropOf,
  readPathOfClip,
} from '@unseenco/backstage-shared/sequence/readPathToPlay'
import type {PathOfClip} from '@unseenco/backstage-shared/sequence/readPathToPlay'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {
  ObjectAddressKey,
  SheetId,
} from '@unseenco/backstage-shared/utils/ids'

/** The path a clip on `host` plays, if it plays one and it is there. Reactive. */
export const getPathOfClip = (
  host: SheetObject,
  source: SequenceClipSource,
): PathOfClip | undefined =>
  readPathOfClip(host.template.project, source, host.address.sheetInstanceId)

/** The path props of an object, by its config. Reactive. */
export function listPathProps(obj: SheetObject): PathToProp[] {
  return [...iteratePropType(val(obj.template.configPointer), [])]
    .filter(({conf}) => conf.type === 'path')
    .map(({path}) => path)
}

export const sourceOfPath = (
  {sheetId, objectKey}: {sheetId: SheetId; objectKey: ObjectAddressKey},
  pathProp: PathToProp,
): SequenceClipSource => ({
  sheetId,
  objectKey,
  pathProp: encodePathToProp(pathProp),
})

/** The name of the prop, for an object that isn't just there for its path. */
export function nameOfPathProp(source: SequenceClipSource): string | undefined {
  const name = (pathPropOf(source) ?? []).join('.')
  return name === 'path' && /\bpath\b/i.test(source.objectKey)
    ? undefined
    : name
}

/** Every path in the project, on the page or only saved. Reactive. */
export function listPathSources(
  project: Project,
): Array<{source: SequenceClipSource; path: PathValue}> {
  const found = new Map<string, {source: SequenceClipSource; path: PathValue}>()
  const add = (source: SequenceClipSource, path: PathValue) => {
    const id = JSON.stringify([
      source.sheetId,
      source.objectKey,
      source.pathProp,
    ])
    if (!found.has(id)) found.set(id, {source, path})
  }

  for (const template of Object.values(val(project.sheetTemplatesP))) {
    const instances: Sheet[] = template
      ? Object.values(val(template.instancesP)).flatMap((s) => s ?? [])
      : []
    for (const sheet of instances) {
      for (const obj of Object.values(val(sheet.objectsP))) {
        if (!obj) continue
        for (const prop of listPathProps(obj)) {
          const path = getDeep(val(obj.getUnsequencedValues()), prop)
          if (isPathValue(path)) add(sourceOfPath(obj.address, prop), path)
        }
      }
    }
  }

  const sheetsById = val(project.pointers.historic.sheetsById) ?? {}
  for (const [sheetId, state] of Object.entries(sheetsById)) {
    const byObject =
      (state as SheetState_Historic | undefined)?.staticOverrides.byObject ?? {}
    for (const [objectKey, values] of Object.entries(byObject)) {
      const walk = (value: unknown, prop: string[]) => {
        if (isPathValue(value)) {
          const address = {
            sheetId: sheetId as SheetId,
            objectKey: objectKey as ObjectAddressKey,
          }
          add(sourceOfPath(address, prop), value)
        } else if (
          value &&
          typeof value === 'object' &&
          !Array.isArray(value)
        ) {
          for (const [key, inner] of Object.entries(value)) {
            walk(inner, [...prop, key])
          }
        }
      }
      walk(values, [])
    }
  }
  return [...found.values()]
}
