import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import React from 'react'
import styled, {css} from 'styled-components'
import {handlesFromCssCubicBezierArgs} from './shared'
import SVGCurveSegment from './SVGCurveSegment'
import {COLOR_BASE} from './colors'

const Wrapper = styled.div<{isSelected: boolean}>`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  aspect-ratio: 1;

  transition: background-color 0.15s;
  background-color: ${COLOR_BASE};
  border-radius: var(--studio-legacy-radius);
  cursor: pointer;
  outline: none;

  ${({isSelected}) =>
    isSelected &&
    css`
      background-color: #383d42;
    `}

  &:hover {
    background-color: #31353a;
  }

  &:focus {
    background-color: #383d42;
  }
`

type IProps = {
  easing: {
    label: string
    value: string
  }
  tooltipPlacement: 'top' | 'bottom'
  isSelected: boolean
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children'>

const EasingOption = React.forwardRef<HTMLDivElement, IProps>(
  ({easing, tooltipPlacement, ...rest}, ref) => {
    return (
      <Tooltip content={easing.label} side={tooltipPlacement} wrap>
        <Wrapper ref={ref} {...rest}>
          <SVGCurveSegment
            easing={handlesFromCssCubicBezierArgs(easing.value)}
            isSelected={rest.isSelected}
          />
          {/* In the past we used `dangerouslySetInnerHTML={{ _html: fuzzySort.highlight(presetSearchResults[index])}}` 
          to display the name of the easing option, including an underline for the parts of it matching the search
          query. */}
        </Wrapper>
      </Tooltip>
    )
  },
)

export default EasingOption
