import React from 'react'
import {easePoints} from '@unseenco/backstage-shared/sequence/keyframeEase'
import type {Easing} from './shared'

const VIEWBOX_PADDING = 0.75
const SVG_CIRCLE_RADIUS = 0.1
const VIEWBOX_SIZE = 1 + VIEWBOX_PADDING * 2

// The icon takes its colour from the parent (`color`), so a selected option
// can switch it with CSS.
const CURVE_COLOR = 'currentColor'
const CONTROL_COLOR = 'currentColor'
const CONTROL_OPACITY = 0.45
const CONTROL_HITZONE_OPACITY = 0.12

// SVG's y coordinates go from top to bottom, e.g. 1 is vertically lower than 0,
// but easing points go from bottom to top.
const toVerticalSVGSpace = (y: number) => 1 - y

type IProps = {
  easing: Easing
  className?: string
}

const SVGCurveSegment: React.FC<IProps> = (props) => {
  const {easing, className} = props
  const curveColor = CURVE_COLOR
  // With a padding of 0, this results in a "unit viewbox" i.e. `0 0 1 1`.
  // With padding e.g. VIEWBOX_PADDING=0.1, this results in a viewbox of `-0.1 -0,1 1.2 1.2`,
  // i.e. a viewbox with a top left coordinate of -0.1,-0.1 and a width and height of 1.2,
  // resulting in bottom right coordinate of 1.1,1.1
  const SVG_VIEWBOX_ATTR = `${-VIEWBOX_PADDING} ${-VIEWBOX_PADDING} ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`

  // Bezier SVG
  if (Array.isArray(easing)) {
    const leftControlPoint = [easing[0], toVerticalSVGSpace(easing[1])]
    const rightControlPoint = [easing[2], toVerticalSVGSpace(easing[3])]
    return (
      <svg
        className={className}
        height="100%"
        width="100%"
        viewBox={SVG_VIEWBOX_ATTR}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Control lines */}
        <line
          x1="0"
          y1="1"
          x2={leftControlPoint[0]}
          y2={leftControlPoint[1]}
          stroke={CONTROL_COLOR}
          strokeOpacity={CONTROL_OPACITY}
          strokeWidth="0.1"
        />
        <line
          x1="1"
          y1="0"
          x2={rightControlPoint[0]}
          y2={rightControlPoint[1]}
          stroke={CONTROL_COLOR}
          strokeOpacity={CONTROL_OPACITY}
          strokeWidth="0.1"
        />

        {/* Control point hitzonecircles */}
        <circle
          cx={leftControlPoint[0]}
          cy={leftControlPoint[1]}
          r={0.1}
          fill={CONTROL_COLOR}
          fillOpacity={CONTROL_HITZONE_OPACITY}
        />
        <circle
          cx={rightControlPoint[0]}
          cy={rightControlPoint[1]}
          r={0.1}
          fill={CONTROL_COLOR}
          fillOpacity={CONTROL_HITZONE_OPACITY}
        />

        {/* Control point circles */}
        <circle
          cx={leftControlPoint[0]}
          cy={leftControlPoint[1]}
          r={SVG_CIRCLE_RADIUS}
          fill={CONTROL_COLOR}
          fillOpacity={CONTROL_OPACITY}
        />
        <circle
          cx={rightControlPoint[0]}
          cy={rightControlPoint[1]}
          r={SVG_CIRCLE_RADIUS}
          fill={CONTROL_COLOR}
          fillOpacity={CONTROL_OPACITY}
        />

        {/* Bezier curve */}
        <path
          d={`M0 1 C${leftControlPoint[0]} ${leftControlPoint[1]} ${rightControlPoint[0]} 
        ${rightControlPoint[1]} 1 0`}
          stroke={curveColor}
          strokeWidth="0.08"
        />
        <circle cx={0} cy={1} r={SVG_CIRCLE_RADIUS} fill={curveColor} />
        <circle cx={1} cy={0} r={SVG_CIRCLE_RADIUS} fill={curveColor} />
      </svg>
    )
  }

  // Spring and bounce SVG
  if (easing !== 'hold') {
    const points = easePoints(easing).map(
      ([time, value]) => `${time} ${toVerticalSVGSpace(value)}`,
    )
    return (
      <svg
        className={className}
        height="100%"
        width="100%"
        viewBox={SVG_VIEWBOX_ATTR}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d={`M${points.join('L')}`}
          stroke={curveColor}
          strokeWidth="0.08"
        />
        <circle cx={0} cy={1} r={SVG_CIRCLE_RADIUS} fill={curveColor} />
        <circle cx={1} cy={0} r={SVG_CIRCLE_RADIUS} fill={curveColor} />
      </svg>
    )
  }

  // "Hold" SVG
  return (
    <svg
      className={className}
      height="100%"
      width="100%"
      viewBox={SVG_VIEWBOX_ATTR}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <line
        x1="0"
        y1="1"
        x2={1}
        y2={1}
        stroke={curveColor}
        strokeWidth="0.08"
      />
      <line
        x1="1"
        y1="0"
        x2={1}
        y2={1}
        stroke={curveColor}
        strokeWidth="0.08"
      />
      <circle cx={0} cy={1} r={SVG_CIRCLE_RADIUS} fill={curveColor} />
      <circle cx={1} cy={0} r={SVG_CIRCLE_RADIUS} fill={curveColor} />
    </svg>
  )
}
export default SVGCurveSegment
