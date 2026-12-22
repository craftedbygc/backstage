import * as React from 'react'

/** An AI agent connected to this tab. */
function Agent(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={16}
      height={16}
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
      <rect x="2.5" y="5" width="11" height="8.5" rx="2.5" />
      <path d="M8 5V2.5" />
      <path d="M6 8.5V10" />
      <path d="M10 8.5V10" />
    </svg>
  )
}

export default Agent
