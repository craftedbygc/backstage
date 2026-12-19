import * as React from 'react'

function Pencil(props: React.SVGProps<SVGSVGElement>) {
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
        d="M10.9 2.5a1.6 1.6 0 012.3 0l.3.3a1.6 1.6 0 010 2.3l-7.6 7.6a1 1 0 01-.5.3l-2.7.7a.6.6 0 01-.7-.7l.7-2.7a1 1 0 01.3-.5l7.9-7.3zm1.4.9l-.3-.3a.4.4 0 00-.6 0L10 4.1l1.9 1.9 1.7-1.7-.3-.3zM11 6.9L9.1 5 3.9 10l-.4 1.5L5 11.1 11 6.9z"
        fill="currentColor"
      />
    </svg>
  )
}

export default Pencil
