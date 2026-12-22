import React, {useEffect} from 'react'

import {Hue} from './Hue'
import {Saturation} from './Saturation'
import {Alpha} from './Alpha'

import type {
  ColorModel,
  ColorPickerBaseProps,
  AnyColor,
} from '@unseenco/backstage/studio/uiComponents/colorPicker/types'
import {useColorManipulation} from '@unseenco/backstage/studio/uiComponents/colorPicker/hooks/useColorManipulation'
import styles from './ColorPicker.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

interface Props<T extends AnyColor> extends ColorPickerBaseProps<T> {
  colorModel: ColorModel<T>
  /** Leaves out the alpha bar. */
  opaque?: boolean
  /** Rendered under the bars, inside the picker. */
  footer?: React.ReactNode
}

export const AlphaColorPicker = <T extends AnyColor>({
  className,
  colorModel,
  color = colorModel.defaultColor,
  temporarilySetValue,
  permanentlySetValue,
  discardTemporaryValue,
  footer,
  opaque,
  ...rest
}: Props<T>): React.JSX.Element => {
  const [tempHsva, updateHsva] = useColorManipulation<T>(
    colorModel,
    color,
    temporarilySetValue,
    permanentlySetValue,
  )

  useEffect(() => {
    return () => {
      discardTemporaryValue()
    }
  }, [])

  return (
    <div {...rest} className={cx(styles.cp, className)}>
      <Saturation hsva={tempHsva} onChange={updateHsva} />
      <Hue hue={tempHsva.h} onChange={updateHsva} />
      {!opaque && <Alpha hsva={tempHsva} onChange={updateHsva} />}
      {footer}
    </div>
  )
}
