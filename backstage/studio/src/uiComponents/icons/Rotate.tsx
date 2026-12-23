import * as React from 'react'

/** Turn the preview on its side. */
function Rotate(props: React.SVGProps<SVGSVGElement>) {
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
      <rect x="2" y="6.5" width="6" height="7.5" rx="1.3" />
      <path d="M10.5 14h1.7A1.3 1.3 0 0 0 13.5 12.7V10" />
      <path d="M6 3.5h3.5A3 3 0 0 1 12.5 6.5v1" />
      <path d="M10.7 6 12.5 7.8 14.3 6" />
    </svg>
  )
}

export default Rotate
