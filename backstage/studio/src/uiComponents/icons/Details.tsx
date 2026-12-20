import * as React from 'react'

/** Details (sliders). From the Tray boards. */
function Details(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M2.5 4.5h6.5" />
      <path d="M12 4.5h1.5" />
      <path d="M2.5 11.5h1.5" />
      <path d="M7 11.5h6.5" />
      <circle cx="10.5" cy="4.5" r="1.5" />
      <circle cx="5.5" cy="11.5" r="1.5" />
    </svg>
  )
}

export default Details
