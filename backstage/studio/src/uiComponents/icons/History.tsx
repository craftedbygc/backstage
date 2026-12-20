import * as React from 'react'

/** Versions (clock with a back arrow). From the Tray boards. */
function History(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M2.8 8a5.2 5.2 0 1 0 1.6-3.8" />
      <path d="M2.8 2.5v2.8h2.8" />
      <path d="M8 5.5V8l1.8 1.2" />
    </svg>
  )
}

export default History
