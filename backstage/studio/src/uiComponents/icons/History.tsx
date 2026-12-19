import * as React from 'react'

/** Counter-clockwise arrow around a clock: the saved versions. */
function History(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path
        d="M2.5 8a5.5 5.5 0 105.5-5.5c-1.7 0-3.2.8-4.2 2M3.8 2.3v2.6h2.6M8 5v3.2l2 1.3"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default History
