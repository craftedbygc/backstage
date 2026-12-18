import * as React from 'react'

/** Arrow into a tray: write the current state into the project. */
function Publish(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path
        d="M8 10.5V2.5M5 5.5l3-3 3 3M2.5 9.5v3a1 1 0 001 1h9a1 1 0 001-1v-3"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default Publish
