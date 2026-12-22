import React, {useCallback} from 'react'
import {
  alphaToPercent,
  decorateRgba,
  parseHexKeepingAlpha,
  rgb2hex,
} from '@unseenco/backstage-shared/utils/color'
import {validHexRegExp} from '@unseenco/backstage-shared/utils/color'
import BasicStringInput from '@unseenco/backstage/studio/uiComponents/form/BasicStringInput'
import type {BasicNumberInputNudgeFn} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import BasicNumberInput from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import type {RgbaColor} from '@unseenco/backstage/studio/uiComponents/colorPicker/types'
import styles from './HexAlphaRow.module.css'

const ALPHA_RANGE: [number, number] = [0, 100]
const nudgeAlpha: BasicNumberInputNudgeFn = ({deltaX}) => deltaX * 0.5

/**
 * The picker's hex + alpha row (tray.css `.cp-row`): a hex field and an alpha
 * percentage, both editing the same colour the bars do, with the same
 * temporary / permanent / discard semantics as the other inputs.
 */
export const HexAlphaRow: React.FC<{
  color: RgbaColor
  temporarilySetValue: (c: RgbaColor) => void
  permanentlySetValue: (c: RgbaColor) => void
  discardTemporaryValue: () => void
  opaque?: boolean
}> = ({
  color,
  temporarilySetValue,
  permanentlySetValue,
  discardTemporaryValue,
  opaque,
}) => {
  const isValidHex = useCallback(
    (v: string) => validHexRegExp.test(v.trim()),
    [],
  )

  const setHex = (commit: boolean) => (v: string) => {
    // While typing, `#ff00` is a valid `#rgba`; previewing it would zero the
    // alpha and every later keystroke would keep that. Only commit sets alpha.
    if (!commit && /^#*([0-9a-f]{4}|[0-9a-f]{8})$/i.test(v.trim())) return
    const parsed = parseHexKeepingAlpha(v, color.a)
    if (!parsed) return
    const rgba = decorateRgba(parsed)
    commit ? permanentlySetValue(rgba) : temporarilySetValue(rgba)
  }

  const setAlpha = (commit: boolean) => (pct: number) => {
    const rgba = decorateRgba({
      r: color.r,
      g: color.g,
      b: color.b,
      a: Math.min(100, Math.max(0, pct)) / 100,
    })
    commit ? permanentlySetValue(rgba) : temporarilySetValue(rgba)
  }

  return (
    <div className={styles.row}>
      <div className={styles.hex}>
        <BasicStringInput
          variant="field"
          value={rgb2hex(color)}
          temporarilySetValue={setHex(false)}
          permanentlySetValue={setHex(true)}
          discardTemporaryValue={discardTemporaryValue}
          isValid={isValidHex}
        />
      </div>
      {!opaque && (
        <div className={styles.alpha}>
          <BasicNumberInput
            value={alphaToPercent(color.a)}
            temporarilySetValue={setAlpha(false)}
            permanentlySetValue={setAlpha(true)}
            discardTemporaryValue={discardTemporaryValue}
            range={ALPHA_RANGE}
            precision={0}
            nudge={nudgeAlpha}
            unit="%"
          />
        </div>
      )}
    </div>
  )
}
