import * as React from 'react'

/** Six dots: the drag handle on a floating pane's title bar. */
function Grip(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      {...props}
    >
      <circle cx="5.5" cy="5" r="1" />
      <circle cx="10.5" cy="5" r="1" />
      <circle cx="5.5" cy="8" r="1" />
      <circle cx="10.5" cy="8" r="1" />
      <circle cx="5.5" cy="11" r="1" />
      <circle cx="10.5" cy="11" r="1" />
    </svg>
  )
}

export default Grip
