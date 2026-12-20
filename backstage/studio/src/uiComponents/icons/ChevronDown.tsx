import * as React from 'react'

/** Disclosure chevron. From the Tray boards. */
function ChevronDown(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  )
}

export default ChevronDown
