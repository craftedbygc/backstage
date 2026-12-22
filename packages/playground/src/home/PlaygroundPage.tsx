import React, {useEffect, useMemo, useRef, useState} from 'react'
import {DemoCard} from './DemoCard'
import {groupDemos, searchDemos} from './demoList'
import type {DemoEntry} from './demoList'
// @ts-ignore
import {version} from '../../../../backstage/studio/package.json'

const DOCS_URL = 'https://backstage.unseen.co/docs/'
const GITHUB_URL = 'https://github.com/craftedbygc/backstage'

export const PlaygroundPage: React.FC<{demos: DemoEntry[]}> = ({demos}) => {
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || document.activeElement === search.current) return
      event.preventDefault()
      search.current?.focus()
    }
    addEventListener('keydown', onKeyDown)
    return () => removeEventListener('keydown', onKeyDown)
  }, [])

  const groups = useMemo(
    () => groupDemos(searchDemos(demos, query)),
    [demos, query],
  )

  return (
    <>
      <header className="bar">
        <div className="capsule">
          <span className="brand">Backstage.js</span>
          <span className="version">{version}</span>
        </div>
        <nav className="capsule jumps" aria-label="Groups">
          {groups.map(({name}) => (
            <a key={name} href={`#${groupId(name)}`}>
              {name}
            </a>
          ))}
        </nav>
        <div className="capsule">
          <a href={DOCS_URL}>Docs</a>
          <a href={GITHUB_URL}>GitHub</a>
        </div>
      </header>

      <main className="home">
        <div className="intro">
          <div>
            <h1>Playground</h1>
            <p>
              Each demo opens with Studio on the page and is its own project.
              Change anything: your edits stay in this browser until you save a
              version.
            </p>
          </div>
          <form
            className="search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault()
              const first = groups[0]?.demos[0]
              if (query && first) location.href = demoUrl(first)
            }}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
              <circle cx="6" cy="6" r="4.25" />
              <path d="M9.2 9.2 12.5 12.5" />
            </svg>
            <input
              ref={search}
              type="search"
              placeholder="Filter demos"
              aria-label="Filter demos"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                setQuery('')
                event.currentTarget.blur()
              }}
            />
            <kbd>/</kbd>
          </form>
        </div>

        {groups.map(({name, demos}) => (
          <section key={name} id={groupId(name)}>
            <h2>{name}</h2>
            <div
              className="grid"
              data-feature={name === 'Showcase' && !query ? '' : undefined}
              data-compact={
                name === 'Internal' || name === 'Personal' ? '' : undefined
              }
            >
              {demos.map((demo) => (
                <DemoCard
                  key={`${demo.folder}/${demo.name}`}
                  demo={demo}
                  href={demoUrl(demo)}
                  docsHref={demo.docs && `${DOCS_URL}guide/${demo.docs}`}
                />
              ))}
            </div>
          </section>
        ))}

        {groups.length === 0 && (
          <p className="none">
            No demo matches “{query}”.{' '}
            <button className="pg-btn" onClick={() => setQuery('')}>
              Clear
            </button>
          </p>
        )}
      </main>
    </>
  )
}

const groupId = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-')

const demoUrl = ({folder, name}: DemoEntry) =>
  `${import.meta.env.BASE_URL}${folder}/${name}/`
