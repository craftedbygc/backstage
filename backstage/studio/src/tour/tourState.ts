import {Atom, val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {
  isPreviewWindow,
  isRemoteEditorWindow,
} from '@unseenco/backstage/studio/remoteEditor'
import {toggleSettingsPane} from '@unseenco/backstage/studio/settings/settingsStore'
import {tourSteps} from './tourSteps'

/** In the page's URL, it starts the tour whether or not it was seen before. */
export const TOUR_PARAM = 'backstage-tour'
const OFF_VALUES = ['0', 'false', 'off']

/**
 * Kept with the user's settings, though the Settings pane doesn't list it, so
 * that resetting Studio's state doesn't bring the offer back.
 */
const SEEN_ID = 'tourSeen'

export type TourState = {
  /** While `offered`, only the welcome shows, and it leaves the focus alone. */
  phase: 'closed' | 'offered' | 'running'
  /** The place in `tourSteps()`. */
  step: number
}

const CLOSED: TourState = {phase: 'closed', step: 0}

export const tourState = new Atom<TourState>(CLOSED)

let offeredOnFirstVisit = true

/** From `studio.initialize({tour})`. */
export function setTourOnFirstVisit(offered: boolean): void {
  offeredOnFirstVisit = offered
}

const isSeen = () =>
  val(getStudio().atomP.ahistoric.userSettings)?.[SEEN_ID] === true

function rememberSeen(): void {
  if (isSeen()) return
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setUserSetting({id: SEEN_ID, value: true})
  })
}

export function startTour(): void {
  rememberSeen()
  // Settings takes the place of the details pane, which the tour points at.
  toggleSettingsPane(false)
  tourState.set({phase: 'running', step: 0})
}

/** Finished, skipped or declined: any of them stops it from being offered. */
export function closeTour(): void {
  rememberSeen()
  tourState.set(CLOSED)
}

/** Goes `by` steps on, or back. Past the last step, the tour is over. */
export function moveTour(by: 1 | -1): void {
  const step = Math.max(0, tourState.get().step + by)
  if (step >= tourSteps().length) return closeTour()
  rememberSeen()
  tourState.set({phase: 'running', step})
}

/**
 * When Studio opens: starts the tour if the URL asks for it, or offers it to
 * someone who hasn't seen it.
 */
export function openTourOnLoad(): void {
  // The window that opened these has the tour.
  if (isPreviewWindow() || isRemoteEditorWindow()) return
  if (takeParamFromUrl()) startTour()
  else if (
    offeredOnFirstVisit &&
    !isSeen() &&
    tourState.get().phase === 'closed'
  ) {
    tourState.set({phase: 'offered', step: 0})
  }
}

/** Removes the param too, so that a reload doesn't start the tour again. */
function takeParamFromUrl(): boolean {
  const {pathname, search, hash} = location
  const value = new URLSearchParams(search).get(TOUR_PARAM)
  if (value === null) return false
  // By hand: `URLSearchParams` would rewrite the other params.
  const others = search
    .slice(1)
    .split('&')
    .filter((param) => param.split('=')[0] !== TOUR_PARAM)
    .join('&')
  try {
    history.replaceState(
      history.state,
      '',
      pathname + (others && `?${others}`) + hash,
    )
  } catch {
    // Sandboxed frames may refuse.
  }
  return !OFF_VALUES.includes(value.toLowerCase())
}
