import * as React from 'react'

type DockLayoutProps = {
  docked?: boolean
} & React.SVGProps<SVGSVGElement>

/**
 * Docked panels show the "Float panels" glyph (the action), floating panels the
 * "Dock panels" glyph. From the Tray boards.
 */
function DockLayout({docked = false, ...props}: DockLayoutProps) {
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
      {docked ? (
        <>
          <rect x="2.5" y="5.5" width="8" height="8" rx="1.5" />
          <path d="M5.5 5.5V4a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 13.5 4v5a1.5 1.5 0 0 1-1.5 1.5h-1.5" />
        </>
      ) : (
        <>
          <rect x="2" y="2.5" width="12" height="11" rx="2" />
          <path d="M2 6h12" />
          <path d="M6 6v7.5" />
        </>
      )}
    </svg>
  )
}

export default DockLayout
