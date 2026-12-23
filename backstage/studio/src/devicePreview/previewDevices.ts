import getStudio from '@unseenco/backstage/studio/getStudio'
import type {StudioAhistoricState} from '@unseenco/backstage/studio/store/types'
import {isRemoteEditorWindow} from '@unseenco/backstage/studio/remoteEditor'

export type DevicePreviewState = NonNullable<
  StudioAhistoricState['devicePreview']
>
export type Device = DevicePreviewState['device']
type Size = {width: number; height: number}

/** Sizes, not device names: only the page's size is imitated. */
export const devices: Record<Device, Size & {label: string}> = {
  phone: {label: 'Phone', width: 390, height: 844},
  tablet: {label: 'Tablet', width: 820, height: 1180},
}

/** The size the page is laid out at, in CSS px. */
export function previewSize({device, rotated}: DevicePreviewState): Size {
  const {width, height} = devices[device]
  return rotated ? {width: height, height: width} : {width, height}
}

/** How much a preview shrinks to fit. It never grows. */
export function fitScale(size: Size, room: Size): number {
  return Math.max(
    0,
    Math.min(1, room.width / size.width, room.height / size.height),
  )
}

/** Shows the page at a device's size, docking Studio if it floats. */
export function setPreviewDevice(device: Device | undefined): void {
  getStudio().transaction(({drafts, stateEditors}) => {
    if (!device) {
      delete drafts.ahistoric.devicePreview
      return
    }
    if (!drafts.ahistoric.dockedMode) {
      stateEditors.studio.ahistoric.setDockedMode(true)
    }
    drafts.ahistoric.devicePreview = {
      ...drafts.ahistoric.devicePreview,
      device,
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
