import * as React from 'react'

/** Download (mirror of Publish). Drawn in the Tray boards' icon style. */
function Download(props: React.SVGProps<SVGSVGElement>) {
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
      <path d="M8 2.5V10.5" />
      <path d="M5 7.5l3 3 3-3" />
      <path d="M3 10v2.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V10" />
    </svg>
  )
}

export default Download
