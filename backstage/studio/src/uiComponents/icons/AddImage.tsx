import * as React from 'react'

/** Add an image. Drawn in the Tray boards' icon style. */
function AddImage(props: React.SVGProps<SVGSVGElement>) {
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
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <circle cx="6" cy="6.5" r="1.1" />
      <path d="m2.5 12 3.5-3.5 2.5 2.5 1.5-1.5 3.5 3" />
    </svg>
  )
}

export default AddImage
