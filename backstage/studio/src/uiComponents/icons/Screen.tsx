import * as React from 'react'

/** The page at full size. */
function Screen(props: React.SVGProps<SVGSVGElement>) {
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
      <rect x="2" y="3" width="12" height="8.2" rx="1.6" />
      <path d="M6 13.8h4" />
      <path d="M8 11.2v2.6" />
    </svg>
  )
}

export default Screen
