import * as React from 'react'

function Eye(props: React.SVGProps<SVGSVGElement>) {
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
        d="M8 3.5c-3 0-5.3 2-6.4 4.2a.7.7 0 000 .6C2.7 10.5 5 12.5 8 12.5s5.3-2 6.4-4.2a.7.7 0 000-.6C13.3 5.5 11 3.5 8 3.5zm0 1.2c2.3 0 4.2 1.5 5.2 3.3-1 1.8-2.9 3.3-5.2 3.3S3.8 9.8 2.8 8c1-1.8 2.9-3.3 5.2-3.3zM8 5.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4zM8 7a1 1 0 110 2 1 1 0 010-2z"
        fill="currentColor"
      />
    </svg>
  )
}

export default Eye
