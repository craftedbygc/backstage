import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import React from 'react'
import type {EasingPreset} from './shared'
import SVGCurveSegment from './SVGCurveSegment'
import styles from './CurveEditorPopover.module.css'

type IProps = {
  preset: EasingPreset
  tooltipPlacement: 'top' | 'bottom'
  isSelected: boolean
  ref?: React.Ref<HTMLDivElement>
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children'>

const EasingOption = ({
  preset,
  tooltipPlacement,
  isSelected,
  className,
  ref,
  ...rest
}: IProps) => {
  return (
    <Tooltip content={preset.label} side={tooltipPlacement} wrap>
      <div
        ref={ref}
        role="option"
        aria-selected={isSelected}
        {...rest}
        className={cx(styles.option, className)}
        data-selected={isSelected ? '' : undefined}
      >
        <SVGCurveSegment easing={preset.easing} className={styles.optionIcon} />
        <span className={styles.optionLabel}>{preset.label}</span>
      </div>
    </Tooltip>
  )
}

export default EasingOption
