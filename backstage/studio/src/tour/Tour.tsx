import React, {useEffect, useId, useLayoutEffect, useRef, useState} from 'react'
import {isEqual} from 'lodash-es'
import {usePrism, useVal} from '@unseenco/backstage/react'
import {Button} from '@unseenco/backstage/studio/primitives'
import {studioLayers} from '@unseenco/backstage/studio/styles/layers'
import {
  getStudioRect,
  studioWindowSize,
} from '@unseenco/backstage/studio/styles/studioScale'
import {closeTour, moveTour, tourState} from './tourState'
import type {TourState} from './tourState'
import {boxAround, placeCard, placeRing} from './tourPlacement'
import type {Box} from './tourPlacement'
import {tourSteps} from './tourSteps'
import type {TourStep} from './tourSteps'
import styles from './Tour.module.css'

const GUIDE = 'https://backstage.unseen.co/docs/guide/studio/'

type Place = {
  card: {left: number; top: number}
  ring?: Box
  opensPane?: boolean
}

function findPlace(card: HTMLElement, step: TourStep): Place {
  const target = step.find?.(card.getRootNode() as ShadowRoot)
  const box = target && boxAround(target.elements.map(getStudioRect))
  const view = studioWindowSize()
  return {
    card: placeCard(
      box,
      {width: card.offsetWidth, height: card.offsetHeight},
      view,
    ),
    ring: box && placeRing(box, view),
    opensPane: target?.opensPane,
  }
}

/**
 * Where the step's card and ring go. Panes move, close and scroll in ways that
 * nothing reports, so it looks again every frame while the tour is open.
 */
function usePlace(
  cardRef: React.RefObject<HTMLElement | null>,
  step: TourStep,
): Place {
  const [place, setPlace] = useState<Place>({card: {left: 0, top: 0}})
  useLayoutEffect(() => {
    let frame = 0
    const update = () => {
      frame = requestAnimationFrame(update)
      if (!cardRef.current) return
      const next = findPlace(cardRef.current, step)
      setPlace((last) => (isEqual(last, next) ? last : next))
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [cardRef, step])
  return place
}

/** What has the focus, in the page or in Studio's shadow root. */
function focusedElement(): HTMLElement | undefined {
  let el = document.activeElement
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement
  return el instanceof HTMLElement && el !== document.body ? el : undefined
}

const TourCard: React.FC<{state: TourState}> = ({state}) => {
  const isOffer = state.phase === 'offered'
  const steps = useRef(tourSteps()).current
  const step = steps[state.step]
  const isLast = state.step === steps.length - 1
  const text = usePrism(() => step.text(), [step])

  const cardRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const place = usePlace(cardRef, step)
  const titleId = useId()
  const textId = useId()

  // Back goes away on the first step, and would take the focus with it.
  useLayoutEffect(() => {
    if (isOffer || cardRef.current?.contains(focusedElement() ?? null)) return
    nextRef.current?.focus({preventScroll: true})
  }, [isOffer, step])

  useEffect(() => {
    if (isOffer) return
    // Escape also works after a click on the page. Elsewhere in Studio it
    // belongs to the menu or field that has the focus.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (e.composedPath()[0] === document.body) closeTour()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOffer])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    // Studio's own shortcuts would take Space and the arrows.
    e.stopPropagation()
    if (e.key === 'Escape') closeTour()
    else if (isOffer) return
    else if (e.key === 'ArrowRight' && !isLast) moveTour(1)
    else if (e.key === 'ArrowLeft') moveTour(-1)
    else return
    e.preventDefault()
  }

  return (
    <div className={styles.layer} style={{zIndex: studioLayers.tour}}>
      {place.ring && (
        <div
          className={styles.ring}
          style={place.ring}
          data-testid="TourRing"
        />
      )}
      <div
        ref={cardRef}
        className={styles.card}
        style={place.card}
        role="dialog"
        aria-labelledby={titleId}
        aria-describedby={textId}
        data-testid="Tour"
        data-step={step.id}
        onKeyDown={onKeyDown}
      >
        <div aria-live="polite">
          <h2 id={titleId} className={styles.title}>
            {step.title}
          </h2>
          <p id={textId} className={styles.text}>
            {text}
            {place.opensPane && ' It’s hidden now, and this button shows it.'}
            {isLast && (
              <>
                {' '}
                There’s more in{' '}
                <a href={GUIDE} target="_blank" rel="noreferrer">
                  the guide
                </a>
                .
              </>
            )}
          </p>
        </div>
        <div className={styles.foot}>
          {!isOffer && (
            <span className={styles.count}>
              {state.step + 1} of {steps.length}
            </span>
          )}
          {!isLast && (
            <Button variant="ghost" data-testid="Tour-Skip" onClick={closeTour}>
              {isOffer ? 'Not now' : 'Skip'}
            </Button>
          )}
          {state.step > 0 && (
            <Button data-testid="Tour-Back" onClick={() => moveTour(-1)}>
              Back
            </Button>
          )}
          <Button
            ref={nextRef}
            variant="primary"
            data-testid="Tour-Next"
            onClick={() => moveTour(1)}
          >
            {isOffer ? 'Start tour' : isLast ? 'Done' : 'Next'}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** The onboarding tour: a card beside each of Studio's main parts in turn. */
const Tour: React.FC = () => {
  const state = useVal(tourState.pointer)
  const isOpen = state.phase !== 'closed'

  // Closing gives the focus back to what had it, such as a button in Settings.
  const returnTo = useRef<HTMLElement | undefined>(undefined)
  const isRunning = state.phase === 'running'
  if (isRunning && !returnTo.current) returnTo.current = focusedElement()
  useEffect(() => {
    if (isRunning) return
    returnTo.current?.focus({preventScroll: true})
    returnTo.current = undefined
  }, [isRunning])

  return isOpen ? <TourCard state={state} /> : null
}

export default Tour
