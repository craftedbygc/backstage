import * as React from 'react'

/** Preview at tablet size. */
function Tablet(props: React.SVGProps<SVGSVGElement>) {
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
      <rect x="3" y="2" width="10" height="12" rx="1.6" />
      <path d="M7.2 11.8h1.6" />
    </svg>
  )
}

export default Tablet
