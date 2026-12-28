import * as React from 'react'

/** Picks something by clicking it in the scene. */
function Eyedropper(props: React.SVGProps<SVGSVGElement>) {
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
      <path d="M7.5 4.5l4 4" />
      <path d="M8.7 5.7l2.4-2.7a1.4 1.4 0 0 1 2 2l-2.8 2.3" />
      <path d="M8.5 5.5L3 11v2h2l5.5-5.5" />
    </svg>
  )
}

export default Eyedropper
