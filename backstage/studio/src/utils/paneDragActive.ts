import {Atom} from '@unseenco/backstage/dataverse'
import {useLayoutEffect} from 'react'

/**
 * Number of pane drags (move / resize / dock-divider) in progress. While nonzero the
 * sequencer hover frame stamp is suppressed: those drags cancel `pointerdown`,
 * so the pointer can sit over a timeline that merely moved under it.
 */
export const paneDragCountA = new Atom<number>(0)

export const usePaneDragActive = (isDragging: boolean) => {
  useLayoutEffect(() => {
    if (!isDragging) return
    paneDragCountA.set(paneDragCountA.get() + 1)
    return () => paneDragCountA.set(paneDragCountA.get() - 1)
  }, [isDragging])
}
