/** Finding the path that an animation clip plays. Call these in a prism. */
import {val} from '@unseenco/backstage/dataverse'
import type Project from '@unseenco/backstage/projects/Project'
import type {SequenceClipSource} from '@unseenco/backstage/projects/store/types/SheetState_Historic'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type SheetTemplate from '@unseenco/backstage/sheets/SheetTemplate'
import {
  toPathValue,
  isPathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
import type {PathValue} from '@unseenco/backstage-shared/paths/pathValue'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import getDeep from '@unseenco/backstage-shared/utils/getDeep'
import type {SheetInstanceId} from '@unseenco/backstage-shared/utils/ids'

/** The preferred instance of a sheet, or else the default one, or else any. */
export function findSheetInstance(
  template: SheetTemplate,
  preferredInstance: SheetInstanceId,
): Sheet | undefined {
  const instances: Partial<Record<string, Sheet>> = val(template.instancesP)
  return (
    instances[preferredInstance] ??
    instances.default ??
    Object.values(instances).find((s) => !!s)
  )
}

/**
 * The live object at an address of the project, if it is on the page. Of several
 * instances of its sheet, the preferred one, or else the default one.
 */
export function findObjectInstance(
  project: Project,
  {sheetId, objectKey}: Pick<SequenceClipSource, 'sheetId' | 'objectKey'>,
  preferredInstance: SheetInstanceId,
): SheetObject | undefined {
  const template = val(project.sheetTemplatesP)[sheetId]
  const sheet = template && findSheetInstance(template, preferredInstance)
  return sheet && val(sheet.objectsP[objectKey])
}

export function pathPropOf(source: SequenceClipSource): PathToProp | undefined {
  if (!source.pathProp) return undefined
  try {
    const path = JSON.parse(source.pathProp)
    return Array.isArray(path) ? path : undefined
  } catch {
    return undefined
  }
}

export type PathOfClip = {
  path: PathValue
  /** The live object that has it, when that is on the page. */
  object?: SheetObject
}

/**
 * The path that a clip plays: as the object that has it shows it, or when that
 * isn't on the page, as it is saved. `undefined` when there is none, or the clip
 * plays keyframes.
 */
export function readPathOfClip(
  project: Project,
  source: SequenceClipSource,
  preferredInstance: SheetInstanceId,
): PathOfClip | undefined {
  const propPath = pathPropOf(source)
  if (!propPath) return undefined
  const object = findObjectInstance(project, source, preferredInstance)
  if (object) {
    // Paths are never keyframed, so an object can move along its own
    const value = getDeep(val(object.getUnsequencedValues()), propPath)
    return isPathValue(value) ? {path: value, object} : undefined
  }
  const path = toPathValue(
    getDeep(
      val(
        project.pointers.historic.sheetsById[source.sheetId].staticOverrides
          .byObject[source.objectKey],
      ) ?? {},
      propPath,
    ),
  )
  return path && {path}
}
