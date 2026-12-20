import React from 'react'

/** The outline's 14px row icons (Tray-Main `.ti .ic`). */
const Icon: React.FC<{children: React.ReactNode; strokeWidth?: number}> = ({
  children,
  strokeWidth = 1.4,
}) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

/** A project, or a namespace of objects. */
export const FolderIcon = () => (
  <Icon>
    <path d="M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4.5Z" />
  </Icon>
)

export const SheetIcon = () => (
  <Icon>
    <path d="M8 2.5 14 5.5 8 8.5 2 5.5 8 2.5Z" />
    <path d="M2 9l6 3 6-3" />
  </Icon>
)

export const VariantIcon = () => (
  <Icon strokeWidth={1.5}>
    <circle cx="4.5" cy="4" r="1.6" />
    <circle cx="4.5" cy="12" r="1.6" />
    <circle cx="11.5" cy="5.5" r="1.6" />
    <path d="M4.5 5.6v4.8" />
    <path d="M11.5 7.1c0 2.4-2.6 2.9-6.4 3.4" />
  </Icon>
)

export const ObjectIcon = () => (
  <Icon>
    <path d="M8 2 13.5 5v6L8 14 2.5 11V5L8 2Z" />
    <path d="M2.5 5 8 8l5.5-3" />
    <path d="M8 8v6" />
  </Icon>
)

export const TwistIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m4 6 4 4 4-4" />
  </svg>
)
