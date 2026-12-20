import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import React from 'react'
import {handlesFromCssCubicBezierArgs} from './shared'
import SVGCurveSegment from './SVGCurveSegment'
import styles from './CurveEditorPopover.module.css'

type IProps = {
  easing: {
    label: string
    value: string
  }
  tooltipPlacement: 'top' | 'bottom'
  isSelected: boolean
  ref?: React.Ref<HTMLDivElement>
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children'>

const EasingOption = ({
  easing,
  tooltipPlacement,
  isSelected,
  className,
  ref,
  ...rest
}: IProps) => {
  return (
    <Tooltip content={easing.label} side={tooltipPlacement} wrap>
      <div
        ref={ref}
        {...rest}
        className={cx(styles.option, className)}
        data-selected={isSelected ? '' : undefined}
      >
        <SVGCurveSegment
          easing={handlesFromCssCubicBezierArgs(easing.value)}
          className={styles.optionIcon}
        />
        <span className={styles.optionLabel}>{easing.label}</span>
      </div>
    </Tooltip>
  )
}

export default EasingOption
