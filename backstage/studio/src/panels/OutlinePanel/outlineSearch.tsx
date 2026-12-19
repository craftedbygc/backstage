import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import React from 'react'
import styled from 'styled-components'
import {val} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import {fuzzyMatch, splitByMatchIndices} from './outlineSearchMatcher'

/** Reactive read for use inside prisms. */
export function getOutlineSearchQuery(): string {
  return val(getStudio().atomP.ahistoric.outlineSearchQuery)?.trim() ?? ''
}

export function useOutlineSearchQuery(): string {
  return useVal(getStudio().atomP.ahistoric.outlineSearchQuery)?.trim() ?? ''
}

export function setOutlineSearchQuery(query: string): void {
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setOutlineSearchQuery(query)
  })
}

const Mark = styled.span`
  color: var(--studio-accent-text, #7ec3ff);
  text-decoration: underline;
`

/** Renders `text` with the characters matched by `query` highlighted. */
export const HighlightedText: React.FC<{text: string; query: string}> = ({
  text,
  query,
}) => {
  const match = query ? fuzzyMatch(query, text) : null
  if (!match || match.indices.length === 0) return <>{text}</>
  return (
    <>
      {splitByMatchIndices(text, match.indices).map((seg, i) =>
        seg.matched ? <Mark key={i}>{seg.text}</Mark> : seg.text,
      )}
    </>
  )
}

const Wrapper = styled.div`
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  padding: 4px 4px 4px 4px;
  ${pointerEventsAutoInNormalMode};
`

const Input = styled.input`
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  height: 22px;
  padding: 0 22px 0 8px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.9);
  background: var(--studio-panel-bg, #282b2f);
  border: 1px solid var(--studio-border);
  border-radius: var(--studio-legacy-radius);
  outline: none;
  user-select: text;

  &:focus {
    border-color: var(--studio-border-hover);
  }
`

const Clear = styled.button`
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  background: none;
  color: rgba(255, 255, 255, 0.6);
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
  padding: 0 2px;

  &:hover {
    color: white;
  }
`

export const OutlineSearchField: React.FC<{}> = () => {
  const raw = useVal(getStudio().atomP.ahistoric.outlineSearchQuery) ?? ''
  return (
    <Wrapper>
      <Input
        type="text"
        data-testid="outline-search"
        placeholder="Search…"
        value={raw}
        spellCheck={false}
        onChange={(e) => setOutlineSearchQuery(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') setOutlineSearchQuery('')
        }}
      />
      {raw && (
        <Tooltip content="Clear search">
          <Clear
            type="button"
            aria-label="Clear search"
            onClick={() => setOutlineSearchQuery('')}
          >
            ×
          </Clear>
        </Tooltip>
      )}
    </Wrapper>
  )
}
