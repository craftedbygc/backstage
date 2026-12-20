import * as React from 'react'

/** Sequence length handle, right. From the Tray boards. */
function ChevronRightOutline(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={10}
      height={10}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="m10 4 4 4-4 4" />
    </svg>
  )
}

export default ChevronRightOutline
