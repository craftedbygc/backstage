import React from 'react'
import type {DemoEntry} from './demoList'

/** `preview.jpg` of each demo, by folder name. */
const previews = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../shared/*/preview.jpg', {
      eager: true,
      query: '?url',
      import: 'default',
    }),
  ).map(([file, url]) => [file.split('/').at(-2), url]),
)

export const DemoCard: React.FC<{
  demo: DemoEntry
  href: string
  docsHref?: string
}> = ({demo, href, docsHref}) => {
  const preview = demo.folder === 'shared' ? previews[demo.name] : undefined
  const titleId = `demo-${demo.folder}-${demo.name}`
  return (
    <article className="card">
      <a href={href} aria-labelledby={titleId} />
      {preview && (
        <div className="preview">
          <img src={preview} alt="" width="880" height="440" />
        </div>
      )}
      <div className="card-text">
        <h3 id={titleId}>{demo.title}</h3>
        {demo.description && <p>{demo.description}</p>}
        {docsHref && (
          <a
            className="docs"
            href={docsHref}
            aria-label={`Docs for ${demo.title}`}
          >
            Docs
          </a>
        )}
      </div>
    </article>
  )
}
