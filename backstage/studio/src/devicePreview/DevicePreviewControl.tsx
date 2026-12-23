import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {SegmentedControl} from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl'
import {
  Phone,
  Screen,
  Tablet,
} from '@unseenco/backstage/studio/uiComponents/icons'
import React from 'react'
import type {Device} from './previewDevices'
import {devices, setPreviewDevice} from './previewDevices'

const deviceOption = (device: Device, icon: React.ReactNode) => ({
  value: device,
  label: `${devices[device].label} · ${devices[device].width} × ${devices[device].height}`,
  icon,
  iconOnly: true,
})

const options = [
  {
    value: 'full' as const,
    label: 'Full size',
    icon: <Screen />,
    iconOnly: true,
  },
  deviceOption('tablet', <Tablet />),
  deviceOption('phone', <Phone />),
]

/** Full size, tablet or phone. */
const DevicePreviewControl: React.FC = () => {
  const {atomP} = getStudio()
  const device = useVal(atomP.ahistoric.devicePreview)?.device
  // Only docked Studio has a place for the preview.
  const docked = useVal(atomP.historic.dockedMode) ?? false
  return (
    <SegmentedControl<Device | 'full'>
      size="bare"
      aria-label="Page size"
      value={(docked && device) || 'full'}
      onChange={(value) =>
        setPreviewDevice(value === 'full' ? undefined : value)
      }
      options={options}
    />
  )
}

export default DevicePreviewControl
