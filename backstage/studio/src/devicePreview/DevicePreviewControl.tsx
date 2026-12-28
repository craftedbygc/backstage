import {isDockedMode} from '@unseenco/backstage/studio/UIRoot/isDockedMode'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Menu, MenuItem} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {
  Laptop,
  Phone,
  Screen,
  Tablet,
} from '@unseenco/backstage/studio/uiComponents/icons'
import React from 'react'
import {setPreviewDevice} from './previewDevices'
import type {Preset} from './previewDevices'
import {usePresets} from './usePreviewSizes'

function iconFor({width, height}: Preset): React.ReactElement {
  if (Math.min(width, height) < 600) return <Phone />
  return width > height ? <Laptop /> : <Tablet />
}

const fullSize = {device: undefined, icon: <Screen />, label: 'Full size'}

/** The size the page shows at: a button with a menu of them. */
const DevicePreviewControl: React.FC = () => {
  const {atomP} = getStudio()
  const device = useVal(atomP.ahistoric.devicePreview)?.device
  // Only docked Studio has a place for the preview.
  const docked = isDockedMode(useVal(atomP.ahistoric.dockedMode))
  const options = [
    fullSize,
    ...usePresets().map((preset) => ({
      device: preset.id,
      icon: iconFor(preset),
      label: `${preset.label} · ${preset.width} × ${preset.height}`,
    })),
  ]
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
          key={option.device ?? ''}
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
