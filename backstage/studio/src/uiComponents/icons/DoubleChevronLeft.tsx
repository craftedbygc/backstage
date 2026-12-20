import * as React from 'react'

/** Show details (mirror of DoubleChevronRight). From the Tray boards. */
function DoubleChevronLeft(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="m12 4-4 4 4 4" />
      <path d="m7.5 4-4 4 4 4" />
    </svg>
  )
}

export default DoubleChevronLeft
