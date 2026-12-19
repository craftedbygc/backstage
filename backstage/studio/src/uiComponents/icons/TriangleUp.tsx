import * as React from 'react'

function TriangleUp(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="1em"
      height="1em"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M8 1.5l6.5 9.5h-13z" />
    </svg>
  )
}

export default TriangleUp
