import React from 'react'

import type {Interaction} from './Interactive'
import {Interactive} from './Interactive'
import {Pointer} from './Pointer'

import {hsvaToHslString} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/convert'
import {clamp} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/clamp'
import {round} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/round'
import styles from './ColorPicker.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

interface Props {
  className?: string
  hue: number
  onChange: (newHue: {h: number}) => void
}

const HueBase = ({className, hue, onChange}: Props) => {
  const handleMove = (interaction: Interaction) => {
    onChange({h: 360 * interaction.left})
  }

  const handleKey = (offset: Interaction) => {
    // Hue measured in degrees of the color circle ranging from 0 to 360
    onChange({
      h: clamp(hue + offset.left * 360, 0, 360),
    })
  }

  return (
    <div className={cx(styles.bar, styles.hue, className)}>
      <Interactive
        onMove={handleMove}
        onKey={handleKey}
        aria-label="Hue"
        aria-valuetext={round(hue)}
      >
        <Pointer
          left={hue / 360}
          color={hsvaToHslString({h: hue, s: 100, v: 100, a: 1})}
        />
      </Interactive>
    </div>
  )
}

export const Hue = React.memo(HueBase)
