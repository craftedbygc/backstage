import React from 'react'
import type {Interaction} from './Interactive'
import {Interactive} from './Interactive'
import {Pointer} from './Pointer'
import type {HsvaColor} from '@unseenco/backstage/studio/uiComponents/colorPicker/types'
import {hsvaToHslString} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/convert'
import {clamp} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/clamp'
import {round} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/round'
import styles from './ColorPicker.module.css'

interface Props {
  hsva: HsvaColor
  onChange: (newColor: {s: number; v: number}) => void
}

const SaturationBase = ({hsva, onChange}: Props) => {
  const handleMove = (interaction: Interaction) => {
    onChange({
      s: interaction.left * 100,
      v: 100 - interaction.top * 100,
    })
  }

  const handleKey = (offset: Interaction) => {
    // Saturation and brightness always fit into [0, 100] range
    onChange({
      s: clamp(hsva.s + offset.left * 100, 0, 100),
      v: clamp(hsva.v - offset.top * 100, 0, 100),
    })
  }

  const containerStyle = {
    backgroundColor: hsvaToHslString({h: hsva.h, s: 100, v: 100, a: 1}),
  }

  return (
    <div className={styles.sv} style={containerStyle}>
      <Interactive
        onMove={handleMove}
        onKey={handleKey}
        aria-label="Color"
        aria-valuetext={`Saturation ${round(hsva.s)}%, Brightness ${round(
          hsva.v,
        )}%`}
      >
        <Pointer
          top={1 - hsva.v / 100}
          left={hsva.s / 100}
          color={hsvaToHslString(hsva)}
        />
      </Interactive>
    </div>
  )
}

export const Saturation = React.memo(SaturationBase)
