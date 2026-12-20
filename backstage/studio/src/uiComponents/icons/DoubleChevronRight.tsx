import * as React from 'react'

/** Hide details. From the Tray boards. */
function DoubleChevronRight(props: React.SVGProps<SVGSVGElement>) {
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
      <path d="m4 4 4 4-4 4" />
      <path d="m8.5 4 4 4-4 4" />
    </svg>
  )
}

export default DoubleChevronRight
