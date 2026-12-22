import React from 'react'

import {AlphaColorPicker} from './common/AlphaColorPicker'
import type {
  ColorModel,
  ColorPickerBaseProps,
  HsvaColor,
  RgbaColor,
} from '@unseenco/backstage/studio/uiComponents/colorPicker/types'
import {equalColorObjects} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/compare'
import {
  rgbaToHsva,
  hsvaToRgba,
} from '@unseenco/backstage/studio/uiComponents/colorPicker/utils/convert'
import {EditingProvider} from './EditingProvider'
import {HexAlphaRow} from './HexAlphaRow'

const normalizeRgba = (rgba: RgbaColor) => {
  return {
    r: rgba.r / 255,
    g: rgba.g / 255,
    b: rgba.b / 255,
    a: rgba.a,
  }
}

const denormalizeRgba = (rgba: RgbaColor) => {
  return {
    r: rgba.r * 255,
    g: rgba.g * 255,
    b: rgba.b * 255,
    a: rgba.a,
  }
}

const colorModel: ColorModel<RgbaColor> = {
  defaultColor: {r: 0, g: 0, b: 0, a: 1},
  toHsva: (rgba: RgbaColor) => rgbaToHsva(denormalizeRgba(rgba)),
  fromHsva: (hsva: HsvaColor) => normalizeRgba(hsvaToRgba(hsva)),
  equal: equalColorObjects,
}

export const RgbaColorPicker = (
  props: ColorPickerBaseProps<RgbaColor> & {
    /** For colours without alpha: hides its bar and field. */
    opaque?: boolean
  },
): React.JSX.Element => (
  <EditingProvider>
    <AlphaColorPicker
      {...props}
      permanentlySetValue={(newColor) => {
        props.permanentlySetValue!(newColor)
      }}
      colorModel={colorModel}
      footer={
        <HexAlphaRow
          opaque={props.opaque}
          color={props.color}
          temporarilySetValue={props.temporarilySetValue}
          permanentlySetValue={props.permanentlySetValue}
          discardTemporaryValue={props.discardTemporaryValue}
        />
      }
    />
  </EditingProvider>
)
