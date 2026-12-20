import React from 'react'

import type {Interaction} from './Interactive'
import {Interactive} from './Interactive'
import {Pointer} from './Pointer'

import {hsvaToHslaString} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/convert'
import {clamp} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/clamp'
import {round} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/round'
import type {HsvaColor} from '@unseenco/backstage/studio/uiComponents/colorPicker/types'
import styles from './ColorPicker.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

interface Props {
  className?: string
  hsva: HsvaColor
  onChange: (newAlpha: {a: number}) => void
}

export const Alpha = ({
  className,
  hsva,
  onChange,
}: Props): React.JSX.Element => {
  const handleMove = (interaction: Interaction) => {
    onChange({a: interaction.left})
  }

  const handleKey = (offset: Interaction) => {
    // Alpha always fit into [0, 1] range
    onChange({a: clamp(hsva.a + offset.left)})
  }

  // We use `Object.assign` instead of the spread operator
  // to prevent adding the polyfill (about 150 bytes gzipped)
  const colorFrom = hsvaToHslaString(Object.assign({}, hsva, {a: 0}))
  const colorTo = hsvaToHslaString(Object.assign({}, hsva, {a: 1}))

  return (
    <div className={cx(styles.bar, styles.alpha, className)}>
      <div
        className={styles.alphaGradient}
        style={{
          backgroundImage: `linear-gradient(90deg, ${colorFrom}, ${colorTo})`,
        }}
      />
      <Interactive
        onMove={handleMove}
        onKey={handleKey}
        aria-label="Alpha"
        aria-valuetext={`${round(hsva.a * 100)}%`}
      >
        <Pointer checker left={hsva.a} color={hsvaToHslaString(hsva)} />
      </Interactive>
    </div>
  )
}
