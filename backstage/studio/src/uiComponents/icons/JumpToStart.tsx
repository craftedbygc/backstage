import * as React from 'react'

/** Jump to the start (transport). From the Tray boards' transport. */
function JumpToStart(props: React.SVGProps<SVGSVGElement>) {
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
      <path d="M3.5 3.5v9" />
      <path d="M12.5 3.5v9L6 8l6.5-4.5Z" />
    </svg>
  )
}

export default JumpToStart
