import * as React from 'react'

/** Preview at phone size. */
function Phone(props: React.SVGProps<SVGSVGElement>) {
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
      <rect x="4.5" y="2" width="7" height="12" rx="1.6" />
      <path d="M7.4 11.8h1.2" />
    </svg>
  )
}

export default Phone
