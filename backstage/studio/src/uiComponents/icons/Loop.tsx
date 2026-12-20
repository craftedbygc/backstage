import * as React from 'react'

/** Loop playback (transport). From the Tray boards' transport. */
function Loop(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={14}
      height={14}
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
      <path d="M2.5 7.5v-1a2 2 0 0 1 2-2h8" />
      <path d="m10.5 2.5 2 2-2 2" />
      <path d="M13.5 8.5v1a2 2 0 0 1-2 2h-8" />
      <path d="m5.5 13.5-2-2 2-2" />
    </svg>
  )
}

export default Loop
