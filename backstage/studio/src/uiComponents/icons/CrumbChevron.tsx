import * as React from 'react'

/** The thin chevron between breadcrumbs and path segments. */
function CrumbChevron(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="m6 4 4 4-4 4" />
    </svg>
  )
}

export default CrumbChevron
