import * as React from 'react'

/** Step back (transport). From the Tray boards' transport. */
function StepPrev(props: React.SVGProps<SVGSVGElement>) {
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
      <path d="M10 3.5 5.5 8l4.5 4.5" />
    </svg>
  )
}

export default StepPrev
