import * as React from 'react'

/** Merges the floating panes into one with tabs. */
function CombinePanes(props: React.SVGProps<SVGSVGElement>) {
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
      <rect x="2" y="6" width="12" height="7.5" rx="1.8" />
      <path d="M2.8 3.5h2.6" />
      <path d="M6.7 3.5h2.6" />
      <path d="M10.6 3.5h2.6" />
    </svg>
  )
}

export default CombinePanes
