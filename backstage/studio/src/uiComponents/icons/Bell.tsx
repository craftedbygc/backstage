import * as React from 'react'

/** Notifications. From the Tray boards. */
function Bell(props: React.SVGProps<SVGSVGElement>) {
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
      <path d="M4 11V7a4 4 0 1 1 8 0v4l1 1.5H3L4 11Z" />
      <path d="M6.5 14h3" />
    </svg>
  )
}

export default Bell
