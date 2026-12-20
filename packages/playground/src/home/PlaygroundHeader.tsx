import React from 'react'

export function PlaygroundHeader(props: {
  version?: {
    displayText: string
    linkHref?: string
  }
  links: {
    label: string
    href: string
  }[]
}) {
  return (
    <div className="pg-header">
      <div className="pg-header-group">
        <p className="pg-logo">Backstage.js</p>
        {props.version && (
          <div className="pg-version">{props.version.displayText}</div>
        )}
      </div>
      <div className="pg-header-group">
        {props.links.map((link) => (
          <a
            className="pg-link"
            href={link.href}
            key={link.label}
            role="button"
          >
            {link.label}
          </a>
        ))}
      </div>
    </div>
  )
}
