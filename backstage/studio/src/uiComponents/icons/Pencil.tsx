import * as React from 'react'

/** Edit / rename. From the Tray boards. */
function Pencil(props: React.SVGProps<SVGSVGElement>) {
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
      <path d="M10.5 2.5l3 3-8 8h-3v-3l8-8Z" />
    </svg>
  )
}

export default Pencil
