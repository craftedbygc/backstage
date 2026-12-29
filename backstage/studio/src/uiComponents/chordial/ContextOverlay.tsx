import React from 'react'
import {usePrism, useVal} from '@unseenco/backstage/react'
import type {ChodrialElement, ChordialOpts} from './chordialInternals'
import {contextActor, contextStatus} from './contextActor'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'
import ContextMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/ContextMenu/ContextMenu'
import {val} from '@unseenco/backstage/dataverse'

export const ContextOverlay: React.FC<{}> = () => {
  const currentStatus = useVal(contextStatus)

  const s = usePrism(():
    | undefined
    | {
        originalMoseEvent: MouseEvent
        opts: ChordialOpts
        element: ChodrialElement
      } => {
    const status = val(contextStatus)
    if (!status) return undefined
    const optsFn = val(status.element.atom.pointer.optsFn)
    const opts = optsFn()
    return {
      opts: isDetailsOnly()
        ? {...opts, items: opts.items.filter((item) => item.forVisitors)}
        : opts,
      originalMoseEvent: status.originalMouseEvent,
      element: status.element,
    }
  }, [])

  if (!s) return null

  return (
    <ContextMenu
      items={s.opts.items}
      displayName={s.opts.menuTitle}
      clickPoint={s.originalMoseEvent}
      onRequestClose={() => {
        contextActor.send({type: 'requestClose', element: s.element})
      }}
    />
  )
}
