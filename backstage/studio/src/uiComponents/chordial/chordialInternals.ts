import {Atom} from '@unseenco/backstage/dataverse'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import type {ElementType, MutableRefObject} from 'react'
import type {DragOpts} from '@unseenco/backstage/studio/uiComponents/useDrag'
import type React from 'react'

export type ChordialOpts = {
  // shown as the top item in the menu
  menuTitle?: string | React.ReactNode
  items: Array<ContextMenuItem>
  invoke?: (
    e:
      | {type: 'MouseEvent'; event: MouseEvent}
      | {type: 'KeyboardEvent'; event: KeyboardEvent}
      | undefined,
  ) => void
  drag?: DragOpts
}

export type ContextMenuItem = {
  type: 'normal'
  label: string | ElementType
  callback?: (e: React.MouseEvent) => void
  focus?: () => void
  enabled?: boolean
  key?: string
  /** A destructive action, drawn in the danger colour (tray.css `.mi.danger`). */
  danger?: boolean
  /** Also shown to a site's visitors, in `layout: 'details-only'`. */
  forVisitors?: true
}

export type ChordialOptsFn = () => ChordialOpts

export type ChodrialElement = {
  id: string
  returnValue: {
    targetRef: MutableRefObject<$IntentionalAny>
  }
  target: HTMLElement | null | undefined
  atom: Atom<{optsFn: ChordialOptsFn}>
}

let lastId = 0

export function createChordialElement(optsFn: ChordialOptsFn): ChodrialElement {
  const id = (lastId++).toString()
  const atom = new Atom({optsFn})
  const chordialRef: ChodrialElement = {
    id,
    target: null,
    atom,
    returnValue: {
      targetRef: {
        get current() {
          return chordialRef.target
        },
        set current(target: HTMLElement | null | undefined) {
          chordialRef.target = target
          if (!target) return
          targetsWeakmap.set(target, chordialRef)
        },
      },
    },
  }

  return chordialRef
}

export function findChodrialByDomNode(
  el: EventTarget | null,
): ChodrialElement | undefined {
  if (!(el instanceof HTMLElement)) return undefined

  let current = el
  while (current) {
    if (targetsWeakmap.has(current)) {
      return targetsWeakmap.get(current)
    }
    current = current.parentElement!
  }
  return undefined
}

const targetsWeakmap = new WeakMap<HTMLElement, ChodrialElement>()
