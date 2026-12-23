import {getEditedSequenceVariantForObject} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type {SequenceVariantId} from '@unseenco/backstage-shared/sequence/sequenceVariants'
import type Sequence from '@unseenco/backstage/sequences/Sequence'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type Project from '@unseenco/backstage/projects/Project'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type {Studio} from '@unseenco/backstage/studio/Studio'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {IStateEditors} from '@unseenco/backstage/studio/store/stateEditors'
import type {TransactionOptions} from '@unseenco/backstage/studio/StudioStore/StudioStore'
import type {
  WithoutSheetInstance,
  SheetAddress,
} from '@unseenco/backstage-shared/utils/addresses'
import type {
  SequenceTrackId,
  SheetId,
  SheetInstanceId,
} from '@unseenco/backstage-shared/utils/ids'
import {val} from '@unseenco/backstage/dataverse'

const DEFAULT_SEQUENCE_VARIANT = 'default' as SequenceVariantId

/**
 * Returns the sequence for the variant currently being edited in Studio.
 * Unlike `sheet.getSequence()` (which defaults to the runtime active variant),
 * this always uses the studio's active sequence variant.
 */
export function getStudioSequence(sheet: Sheet): Sequence {
  return sheet.getSequence(getStudioActiveSequenceVariant(sheet.address))
}

/**
 * The sequence variant Studio shows and edits: the one it remembers for the
 * sheet, or `default` while the sheet doesn't declare that one (it was removed
 * from the code, or isn't declared yet). Matches the page's preview, see
 * `Sheet.effectiveActiveSequenceVariantD`.
 */
export function getStudioActiveSequenceVariant(
  p: WithoutSheetInstance<SheetAddress>,
): SequenceVariantId {
  const studio = getStudio()
  if (!studio) return DEFAULT_SEQUENCE_VARIANT

  const variant = val(
    studio.atomP.historic.projects.stateByProjectId[p.projectId].stateBySheetId[
      p.sheetId
    ].activeSequenceVariant,
  )

  if (!variant || variant === DEFAULT_SEQUENCE_VARIANT)
    return DEFAULT_SEQUENCE_VARIANT

  const project = val(studio.projectsP[p.projectId])
  const template = project && val(project.sheetTemplatesP[p.sheetId])
  return !template || template.getSequenceVariants().includes(variant)
    ? variant
    : DEFAULT_SEQUENCE_VARIANT
}

/**
 * The variant a person's edits to the object go to: the active one if the object
 * is overridden in it, else `default`, whose values it shows.
 */
export function getStudioEditedSequenceVariant(
  obj: SheetObject,
): SequenceVariantId {
  const {sheetId, objectKey} = obj.address
  const variantObjectOverrides = val(
    obj.template.project.pointers.historic.sheetsById[sheetId]
      .variantObjectOverrides,
  )
  return getEditedSequenceVariantForObject(
    {variantObjectOverrides},
    getStudioActiveSequenceVariant(obj.sheet.address),
    objectKey,
  )
}

function applyStudioPreviewVariantToSheet(
  project: Project,
  p: WithoutSheetInstance<SheetAddress>,
  variant: SequenceVariantId,
): void {
  const template = val(project.sheetTemplatesP[p.sheetId])
  if (!template) return

  template
    .getInstance('default' as SheetInstanceId)
    .setStudioPreviewVariantOverride(variant)
}

/**
 * Syncs studio's persisted active variants to sheet preview overrides.
 * Call when studio attaches to projects so runtime `setActiveSequenceVariant()`
 * cannot override the studio editing variant.
 */
export function syncAllStudioPreviewVariants(studio: Studio): void {
  const projects = val(studio.projectsP)

  for (const project of Object.values(projects)) {
    if (!project) continue

    const projectState = val(
      studio.atomP.historic.projects.stateByProjectId[
        project.address.projectId
      ],
    )
    if (!projectState) continue

    for (const sheetId of Object.keys(
      projectState.stateBySheetId,
    ) as SheetId[]) {
      const sheetState = projectState.stateBySheetId[sheetId]
      const variant =
        sheetState?.activeSequenceVariant ?? DEFAULT_SEQUENCE_VARIANT
      applyStudioPreviewVariantToSheet(
        project,
        {projectId: project.address.projectId, sheetId},
        variant,
      )
    }
  }
}

/**
 * Makes the page show the variants Studio shows after undo or redo, which can
 * switch a sheet's variant or drop Studio's state for the sheet.
 */
export function resyncStudioPreviewVariants(studio: Studio): void {
  for (const project of Object.values(val(studio.projectsP))) {
    for (const sheet of project?.getSheets() ?? []) {
      if (!sheet.hasStudioPreviewVariantOverride()) continue
      sheet.setStudioPreviewVariantOverride(
        getStudioActiveSequenceVariant(sheet.address),
      )
    }
  }
}

/** Like `syncAllStudioPreviewVariants`, for one sheet when it is created. */
export function syncStudioPreviewVariant(studio: Studio, sheet: Sheet): void {
  const {projectId, sheetId, sheetInstanceId} = sheet.address
  // As above: only the default instance, once Studio has state for the sheet.
  if (sheetInstanceId !== 'default') return
  const sheetState = val(
    studio.atomP.historic.projects.stateByProjectId[projectId].stateBySheetId[
      sheetId
    ],
  )
  if (!sheetState) return
  sheet.setStudioPreviewVariantOverride(
    sheetState.activeSequenceVariant ?? DEFAULT_SEQUENCE_VARIANT,
  )
}

export function setStudioActiveSequenceVariant(
  p: WithoutSheetInstance<SheetAddress>,
  variant: SequenceVariantId,
  stateEditors?: IStateEditors,
  opts?: Pick<TransactionOptions, 'withoutUndoStep'>,
): void {
  const apply = (editors: IStateEditors) => {
    editors.studio.historic.projects.stateByProjectId.stateBySheetId.setActiveSequenceVariant(
      {...p, variant},
    )
  }

  if (stateEditors) {
    apply(stateEditors)
  } else {
    getStudio()!.transaction(({stateEditors: editors}) => apply(editors), opts)
  }

  const studio = getStudio()
  if (!studio) return

  const project = val(studio.projectsP)[p.projectId]
  if (!project) return

  applyStudioPreviewVariantToSheet(project, p, variant)
}

/**
 * Returns which sequence variant owns the given track for the active studio variant.
 */
export function getStudioTrackSequenceVariant(
  sheetObject: SheetObject,
  trackId: SequenceTrackId,
): SequenceVariantId {
  const activeVariant = getStudioActiveSequenceVariant(
    sheetObject.sheet.address,
  )
  return (
    sheetObject.template.getSequenceVariantOwningTrack(
      trackId,
      activeVariant,
    ) ?? activeVariant
  )
}

/**
 * Returns a pointer to the active sequence variant's historic state for a sheet.
 * Use inside reactive contexts (prisms) where the active variant may change.
 *
 * Note: for `tracksByObject` reads, prefer {@link valTracksByObjectForSheetVariant}
 * which also handles the legacy `sequence` field.
 */
export function pointerToActiveSheetSequence(
  project: Project,
  sheetId: SheetId,
  p: WithoutSheetInstance<SheetAddress>,
) {
  const variant = getStudioActiveSequenceVariant(p)
  return project.pointers.historic.sheetsById[sheetId].sequencesById[variant]
}
