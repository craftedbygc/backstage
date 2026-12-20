import * as React from 'react'

/** Graph editor toggle. From the Tray boards. */
function GraphCurve(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M2.5 13.5C7 13.5 8 2.5 13.5 2.5" />
    </svg>
  )
}

export default GraphCurve
