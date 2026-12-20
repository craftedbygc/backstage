import * as React from 'react'

/** Step forward (transport). From the Tray boards' transport. */
function StepNext(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  )
}

export default StepNext
