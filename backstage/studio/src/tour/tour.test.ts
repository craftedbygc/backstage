/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {val} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {settingsPaneOpen} from '@unseenco/backstage/studio/settings/settingsStore'
import {resetStudioFieldsInPersistentState} from '@unseenco/backstage/studio/StudioStore/resetPersistentState'
import {setRuntimeStudioMode} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {setStudioLayout} from '@unseenco/backstage/studio/utils/studioLayout'
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import Tour from './Tour'
import {
  closeTour,
  moveTour,
  openTourOnLoad,
  setTourOnFirstVisit,
  startTour,
  tourState,
} from './tourState'
import {tourSteps} from './tourSteps'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const ahistoric = () => val(getStudio().atomP.ahistoric)
const phase = () => tourState.get().phase
const ids = () => tourSteps().map(({id}) => id)

beforeAll(() => setupTestSheet({staticOverrides: {byObject: {}}}))

beforeEach(() => {
  closeTour()
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setUserSetting({
      id: 'tourSeen',
      value: undefined,
    })
  })
  setTourOnFirstVisit(true)
  history.replaceState(null, '', '/page')
})

describe('on load', () => {
  test('a first visit offers the tour until it is answered', () => {
    openTourOnLoad()
    expect(phase()).toBe('offered')

    // A reload without an answer offers it again.
    tourState.set({phase: 'closed', step: 0})
    openTourOnLoad()
    expect(phase()).toBe('offered')

    closeTour()
    openTourOnLoad()
    expect(phase()).toBe('closed')
  })

  test('starting it is an answer too', () => {
    openTourOnLoad()
    moveTour(1)
    expect(tourState.get()).toEqual({phase: 'running', step: 1})
    tourState.set({phase: 'closed', step: 0})
    openTourOnLoad()
    expect(phase()).toBe('closed')
  })

  test('`tour: false` stops the offer, but not the URL param', () => {
    setTourOnFirstVisit(false)
    openTourOnLoad()
    expect(phase()).toBe('closed')
    history.replaceState(null, '', '/page?backstage-tour')
    openTourOnLoad()
    expect(phase()).toBe('running')
  })

  test('the URL param starts a tour that was seen, and leaves the URL', () => {
    closeTour()
    history.replaceState(
      {own: 1},
      '',
      '/page?backstage&backstage-tour&a=%20b#c',
    )
    openTourOnLoad()
    expect(tourState.get()).toEqual({phase: 'running', step: 0})
    expect(location.search + location.hash).toBe('?backstage&a=%20b#c')
    expect(history.state).toEqual({own: 1})
  })

  test('?backstage-tour=0 starts nothing', () => {
    closeTour()
    history.replaceState(null, '', '/page?backstage-tour=0')
    openTourOnLoad()
    expect(phase()).toBe('closed')
    expect(location.search).toBe('')
  })
})

test('resetting Studio’s state doesn’t bring the offer back', () => {
  closeTour()
  const reset = resetStudioFieldsInPersistentState({
    historic: {innerState: {}},
    ahistoric: ahistoric(),
  } as any)
  expect(reset.ahistoric.userSettings).toEqual({tourSeen: true})
})

test('it changes nothing else in the saved state, and is no undo step', () => {
  const before = ahistoric()
  const historic = val(getStudio().atomP.historic)
  startTour()
  for (const _ of tourSteps()) moveTour(1)
  expect(phase()).toBe('closed')
  expect(ahistoric()).toEqual({
    ...before,
    userSettings: {...before.userSettings, tourSeen: true},
  })
  expect(val(getStudio().atomP.historic)).toBe(historic)
})

test('started from Settings, it makes way for the details pane', () => {
  settingsPaneOpen.set(true)
  startTour()
  expect(settingsPaneOpen.get()).toBe(false)
})

describe('steps', () => {
  afterEach(() => {
    setStudioLayout()
    setRuntimeStudioMode(undefined)
  })

  test('Lite has none about animation', () => {
    if (process.env.BACKSTAGE_LITE_TEST !== '1') {
      expect(ids()).toEqual([
        'welcome',
        'outline',
        'details',
        'animate',
        'sequencer',
        'saving',
        'finish',
      ])
    }
    setRuntimeStudioMode('lite')
    expect(ids()).toEqual(['welcome', 'outline', 'details', 'saving', 'finish'])
    const texts = tourSteps().map((step) => step.text())
    expect(texts.join(' ')).not.toMatch(/keyframe|sequencer|playhead/i)
  })

  test('the single pane has no outline', () => {
    setStudioLayout('single-pane')
    expect(ids()).not.toContain('outline')
    expect(tourSteps()[1].text()).toMatch(/folder/)
  })
})

describe('the card', () => {
  let root: Root
  const part = (name: string, box: [number, number, number, number]) => {
    const el = document.body.appendChild(document.createElement('div'))
    el.dataset.tour = name
    const [left, top, width, height] = box
    el.getBoundingClientRect = () => new DOMRect(left, top, width, height)
    return el
  }
  const card = () => document.querySelector<HTMLElement>('[data-testid="Tour"]')
  /** Prisms reach React a tick later. */
  const run = (change: () => void) =>
    act(async () => {
      change()
      getCoreTicker().tick()
      await new Promise((resolve) => setTimeout(resolve, 40))
    })
  const press = (key: string) =>
    run(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}),
      )
    })
  const setPin = (visible: boolean) =>
    getStudio().transaction(({stateEditors}) => {
      stateEditors.studio.ahistoric.setPinOutline(visible)
    })

  beforeAll(() => {
    // jsdom has none.
    ;(globalThis as any).DOMRect ??= class {
      constructor(
        public left = 0,
        public top = 0,
        public width = 0,
        public height = 0,
      ) {}
    }
  })
  beforeEach(() => {
    root = createRoot(document.body.appendChild(document.createElement('div')))
    act(() => root.render(React.createElement(Tour)))
  })
  afterEach(() => {
    act(() => root.unmount())
    setPin(true)
    document.body.replaceChildren()
  })

  test('an offer leaves the focus alone; a running tour takes it and gives it back', async () => {
    const button = document.body.appendChild(document.createElement('button'))
    button.focus()
    await run(openTourOnLoad)
    expect(card()!.textContent).toMatch(/Not now/)
    expect(document.activeElement).toBe(button)
    await run(startTour)
    expect(document.activeElement!.textContent).toBe('Next')
    await press('Escape')
    expect(card()).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  test('the arrow keys move through it, and other shortcuts don’t hear them', async () => {
    const heard = jest.fn()
    window.addEventListener('keydown', heard)
    await run(startTour)
    await press('ArrowRight')
    expect(card()!.dataset.step).toBe('outline')
    await press('ArrowLeft')
    expect(card()!.dataset.step).toBe('welcome')
    // Back was there and went.
    expect(card()!.contains(document.activeElement)).toBe(true)
    await press(' ')
    expect(heard).not.toHaveBeenCalled()
    window.removeEventListener('keydown', heard)
  })

  test('it points at the button of a hidden pane, without showing the pane', async () => {
    part('outline', [20, 40, 200, 500])
    part('outline-button', [10, 5, 28, 28])
    const ring = () =>
      document.querySelector<HTMLElement>('[data-testid="TourRing"]')!
    await run(startTour)
    await run(() => moveTour(1))
    expect(ring().style.width).toBe('206px')
    expect(card()!.textContent).not.toMatch(/hidden/)

    await run(closeTour)
    setPin(false)
    await run(startTour)
    await run(() => moveTour(1))
    expect(ring().style.width).toBe('34px')
    expect(card()!.textContent).toMatch(/hidden/)
    expect(ahistoric().pinOutline).toBe(false)
  })

  test('it goes on when nothing it could point at is there', async () => {
    await run(startTour)
    for (const step of tourSteps()) {
      expect(card()!.dataset.step).toBe(step.id)
      await run(() => moveTour(1))
    }
    expect(card()).toBeNull()
  })
})
