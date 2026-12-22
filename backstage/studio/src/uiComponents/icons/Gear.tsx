import * as React from 'react'

/** Settings: a cog with six teeth. */
function Gear(props: React.SVGProps<SVGSVGElement>) {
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
      <circle cx="8" cy="8" r="2" />
      <path d="M6.27 3.41L6.69 1.53L9.31 1.53L9.73 3.41L11.11 4.21L12.95 3.63L14.26 5.9L12.83 7.2L12.83 8.8L14.26 10.1L12.95 12.37L11.11 11.79L9.73 12.59L9.31 14.47L6.69 14.47L6.27 12.59L4.89 11.79L3.05 12.37L1.74 10.1L3.17 8.8L3.17 7.2L1.74 5.9L3.05 3.63L4.89 4.21Z" />
    </svg>
  )
}

export default Gear
