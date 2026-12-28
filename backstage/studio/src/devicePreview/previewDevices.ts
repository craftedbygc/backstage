import {isDockedMode} from '@unseenco/backstage/studio/UIRoot/isDockedMode'
import {DEV_SERVER_PROJECT_SETTINGS} from '@unseenco/backstage-shared/devServerProtocol'
import type {
  PageSize,
  PreviewSizes,
} from '@unseenco/backstage-shared/devServerProtocol'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {StudioAhistoricState} from '@unseenco/backstage/studio/store/types'
import {isRemoteEditorWindow} from '@unseenco/backstage/studio/remoteEditor'
import {clamp} from 'lodash-es'

export type DevicePreviewState = NonNullable<
  StudioAhistoricState['devicePreview']
>

/** A size the page can be previewed at. */
export type Preset = PageSize & {
  /** The name in lower case: "phone" in a config file is Studio's Phone. */
  id: string
  label: string
}

/** Sizes, not device names: only the page's size is imitated. */
export const builtInSizes: PreviewSizes = {
  Tablet: {width: 820, height: 1180},
  Phone: {width: 390, height: 844},
}

export const presetId = (label: string): string => label.trim().toLowerCase()

/** Later lists change the sizes of earlier ones by name, or add to them. */
export function listPresets(...lists: PreviewSizes[]): Preset[] {
  const presets = new Map<string, Preset>()
  for (const sizes of lists) {
    for (const [name, {width, height}] of Object.entries(sizes)) {
      const id = presetId(name)
      presets.set(id, {id, label: name.trim(), width, height})
    }
  }
  return [...presets.values()]
}

export const sameSize = (a: PageSize, b: PageSize): boolean =>
  a.width === b.width && a.height === b.height

/**
 * `sizes` with `label` at `size`, in its place if it's there already. Without
 * a size, or at the one it has anyway (`inherited`), it's left out.
 */
export function withPreset(
  sizes: PreviewSizes,
  label: string,
  size: PageSize | undefined,
  inherited?: PageSize,
): PreviewSizes {
  const id = presetId(label)
  const kept = size && !(inherited && sameSize(size, inherited))
  const next: PreviewSizes = {}
  for (const [name, own] of Object.entries(sizes)) {
    if (presetId(name) !== id) next[name] = own
    else if (kept) next[label] = size
  }
  if (kept) next[label] = size
  return next
}

/** `sizes` with one renamed, in its place. */
export function renamePreset(
  sizes: PreviewSizes,
  from: string,
  to: string,
): PreviewSizes {
  return Object.fromEntries(
    Object.entries(sizes).map(([name, size]) => [
      name === from ? to : name,
      size,
    ]),
  )
}

/** Swaps the sides, for a preview on its side. */
export const rotateSize = ({width, height}: PageSize): PageSize => ({
  width: height,
  height: width,
})

export function clampSide(side: number): number {
  const {min, max} = DEV_SERVER_PROJECT_SETTINGS.previewSizes
  return clamp(Math.round(side), min, max)
}

/** How much a preview shrinks to fit. It never grows. */
export function fitScale(size: PageSize, room: PageSize): number {
  return Math.max(
    0,
    Math.min(1, room.width / size.width, room.height / size.height),
  )
}

/** Shows the page at a preset's size, docking Studio if it floats. */
export function setPreviewDevice(id: string | undefined): void {
  getStudio().transaction(({drafts, stateEditors}) => {
    if (!id) {
      delete drafts.ahistoric.devicePreview
      return
    }
    if (!isDockedMode(drafts.ahistoric.dockedMode)) {
      stateEditors.studio.ahistoric.setDockedMode(true)
    }
    // Upright: a laptop's size is on its side already.
    if (drafts.ahistoric.devicePreview?.device !== id) {
      drafts.ahistoric.devicePreview = {device: id}
    }
  })
}

export function rotatePreview(): void {
  getStudio().transaction(({drafts}) => {
    const preview = drafts.ahistoric.devicePreview
    if (preview) preview.rotated = !preview.rotated
  })
}

/** This page's address, without the part that makes it a remote editor. */
export function previewUrl(): string {
  const url = new URL(window.location.href)
  if (isRemoteEditorWindow()) url.hash = ''
  return url.href
}
