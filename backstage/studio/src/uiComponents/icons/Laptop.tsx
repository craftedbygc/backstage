import * as React from 'react'

/** Preview at a wide size. */
function Laptop(props: React.SVGProps<SVGSVGElement>) {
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
      <rect x="3" y="3.2" width="10" height="7.2" rx="1.4" />
      <path d="M1.8 12.9h12.4" />
    </svg>
  )
}

export default Laptop
