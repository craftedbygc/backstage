import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Menu, MenuItem} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {
  Phone,
  Screen,
  Tablet,
} from '@unseenco/backstage/studio/uiComponents/icons'
import React from 'react'
import type {Device} from './previewDevices'
import {devices, setPreviewDevice} from './previewDevices'

const deviceOption = (device: Device, icon: React.ReactElement) => {
  const {label, width, height} = devices[device]
  return {device, icon, label: `${label} · ${width} × ${height}`}
}

const fullSize = {device: undefined, icon: <Screen />, label: 'Full size'}
const options = [
  fullSize,
  deviceOption('tablet', <Tablet />),
  deviceOption('phone', <Phone />),
]

/** The size the page shows at: a button with a menu of them. */
const DevicePreviewControl: React.FC = () => {
  const {atomP} = getStudio()
  const device = useVal(atomP.ahistoric.devicePreview)?.device
  // Only docked Studio has a place for the preview.
  const docked = useVal(atomP.ahistoric.dockedMode) ?? false
  const current =
    (docked && options.find((option) => option.device === device)) || fullSize
  return (
    <Menu
      tooltip={`Page size: ${current.label}`}
      trigger={
        <IconButton
          label="Page size"
          data-testid="DevicePreview-MenuButton"
          selected={current !== fullSize}
        >
          {current.icon}
        </IconButton>
      }
    >
      {options.map((option) => (
        <MenuItem
          key={option.label}
          icon={option.icon}
          checked={option === current}
          onClick={() => setPreviewDevice(option.device)}
        >
          {option.label}
        </MenuItem>
      ))}
    </Menu>
  )
}

export default DevicePreviewControl
