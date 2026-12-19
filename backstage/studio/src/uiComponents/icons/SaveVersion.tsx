import * as React from 'react'

/** Floppy disk: save a version of the current state. */
function SaveVersion(props: React.SVGProps<SVGSVGElement>) {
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
        d="M3.5 2.5h7.2l2.8 2.8v7.2a1 1 0 01-1 1h-9a1 1 0 01-1-1v-9a1 1 0 011-1zM5 2.5v3.2h5V2.5M5 13.5V9.5h6v4"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default SaveVersion
