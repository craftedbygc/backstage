/*
 * @jest-environment jsdom
 *
 * The pane of `layout: 'single-pane'` and `'details-only'`.
 */
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import {createBackstageInternalLogger} from '@unseenco/backstage-shared/logger'
import globals from '@unseenco/backstage-shared/globals'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {getCoreTicker} from '@unseenco/backstage/coreTicker'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {TooltipProvider} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {isDockedMode} from '@unseenco/backstage/studio/UIRoot/isDockedMode'
import StateConflictDialog from '@unseenco/backstage/studio/UIRoot/StateConflictDialog'
import {
  setStudioLayout,
  type StudioLayout,
} from '@unseenco/backstage/studio/utils/studioLayout'
import {ProvideLogger} from '@unseenco/backstage/studio/uiComponents/useLogger'
import React, {act} from 'react'
import {createRoot} from 'react-dom/client'
import SinglePane from './SinglePane'

const settle = (change?: () => void) =>
  act(async () => {
    change?.()
    getCoreTicker().tick()
    await new Promise((resolve) => setTimeout(resolve, 40))
    getCoreTicker().tick()
  })

const config = {size: 1, gap: 2}

let stop: () => Promise<void>

async function setup(layout: StudioLayout, keys: string[]) {
  ;(globalThis as $IntentionalAny).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView = jest.fn()
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  setStudioLayout(layout)
  const saved = {
    definitionVersion: globals.currentProjectStateDefinitionVersion,
    revisionHistory: ['saved'],
    sheetsById: {},
  } as $IntentionalAny
  const {projectPublic, studio} = await setupTestProject(saved)
  const sheet = projectPublic.sheet('Scene')
  const objects = keys.map((key) => sheet.object(key, config))

  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  stop = async () => {
    await settle(() => root.unmount())
    host.remove()
    // Projects stay in the page, for the next test too.
    keys.forEach((key) => sheet.object(key, config, {visible: false}))
    studio.transaction(({stateEditors}) => {
      const {ahistoric, historic} = stateEditors.studio
      ahistoric.setPinDetails(true)
      ahistoric.setSinglePane({collapsed: false})
      historic.panels.outline.selection.set([])
    })
  }
  await settle(() =>
    root.render(
      React.createElement(
        ProvideLogger,
        {logger: createBackstageInternalLogger().getLogger()},
        React.createElement(
          TooltipProvider,
          null,
          React.createElement(SinglePane),
          React.createElement(StateConflictDialog),
        ),
      ),
    ),
  )
  const folders = () =>
    Array.from(
      host.querySelectorAll('section > div > button[aria-expanded]'),
      (el) =>
        `${el.getAttribute('aria-expanded') === 'true' ? '-' : '+'} ${el.textContent}`,
    )
  return {
    studio,
    projectId: projectPublic.address.projectId,
    objects,
    host,
    folders,
    rows: () => host.querySelectorAll('[data-prop-row]').length,
    button: (name: string) =>
      host.querySelector<HTMLElement>(`button[aria-label="${name}"]`),
    toggle: (name: string) =>
      settle(() =>
        Array.from(host.querySelectorAll<HTMLElement>('section button'))
          .find((el) => el.textContent === name)!
          .click(),
      ),
    selection: () =>
      studio.publicApi.selection.map(
        ({address}) => (address as $IntentionalAny).objectKey,
      ),
  }
}

afterEach(async () => {
  await stop()
  setStudioLayout()
})

test('objects are folders with their own props, in the folders of their keys', async () => {
  const pane = await setup('single-pane', ['Card', 'Card / Chip', 'Page / Ink'])
  // Three objects: they start open. `Card` is an object and a folder.
  expect(pane.folders()).toEqual(['- Card', '- Chip', '- Page', '- Ink'])
  expect(pane.rows()).toBe(6)
  expect(pane.host.textContent).not.toContain('Shared props')
})

test('more objects start closed, and opening one selects it', async () => {
  const pane = await setup('single-pane', ['A', 'B', 'C', 'D / E'])
  expect(pane.folders()).toEqual(['+ A', '+ B', '+ C', '- D', '+ E'])

  await pane.toggle('B')
  expect(pane.folders()[1]).toBe('- B')
  expect(pane.rows()).toBe(2)
  expect(pane.selection()).toEqual(['B'])

  await pane.toggle('B')
  expect(pane.rows()).toBe(0)
  expect(pane.selection()).toEqual([])
})

test('an object selected elsewhere opens, with the folders it is in', async () => {
  const pane = await setup('single-pane', ['A', 'B', 'C', 'D / E'])
  await pane.toggle('D')
  expect(pane.folders()).not.toContain('+ E')

  await settle(() => pane.studio.publicApi.setSelection([pane.objects[3]]))
  expect(pane.folders()).toEqual(['+ A', '+ B', '+ C', '- D', '- E'])
})

test('it always floats, and can be closed', async () => {
  const pane = await setup('single-pane', ['A'])
  expect(isDockedMode(true)).toBe(false)
  await settle(() => pane.button('Close')!.click())
  expect(pane.host.textContent).toBe('')
})

test('collapsed, only the bar is left', async () => {
  const pane = await setup('single-pane', ['A'])
  await settle(() => pane.button('Collapse')!.click())
  expect(pane.rows()).toBe(0)
  expect(pane.button('Expand')).toBeTruthy()
})

describe('for visitors', () => {
  test('there is nothing to close, export or select', async () => {
    const pane = await setup('details-only', ['A', 'B', 'C', 'D'])
    await pane.toggle('A')
    expect(pane.rows()).toBe(2)
    expect(pane.button('Close')).toBeNull()
    expect(pane.button('Pane options')).toBeNull()
    expect(pane.host.querySelector('input[type="search"]')).toBeNull()
    expect(pane.selection()).toEqual([])
  })

  test('it shows, also when Details was closed as a developer', async () => {
    const pane = await setup('details-only', ['A'])
    await settle(() =>
      pane.studio.transaction(({stateEditors}) =>
        stateEditors.studio.ahistoric.setPinDetails(false),
      ),
    )
    expect(pane.rows()).toBe(2)
  })

  test('Reset puts everything back, in one step', async () => {
    const pane = await setup('details-only', ['A', 'B'])
    const [a, b] = pane.objects
    expect(pane.button('Reset')).toBeNull()
    await settle(() =>
      pane.studio.transaction(({set}) => {
        set(privateAPI(a).propsP.size, 5)
        set(privateAPI(b).propsP.gap, 7)
      }),
    )
    await settle(() => pane.button('Reset')!.click())
    expect([a.value.size, b.value.gap]).toEqual([1, 2])
    expect(pane.button('Reset')).toBeNull()

    await settle(() => pane.studio.undo())
    expect([a.value.size, b.value.gap]).toEqual([5, 7])
  })

  test('a newly deployed state replaces their changes without asking', async () => {
    const pane = await setup('details-only', ['A'])
    const {projectId, studio} = pane
    const deployed = {
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      revisionHistory: ['deployed'],
      sheetsById: {},
    } as $IntentionalAny
    await settle(() =>
      studio.transaction(({drafts}) => {
        drafts.ephemeral.coreByProject[projectId]!.loadingState = {
          type: 'browserStateIsNotBasedOnDiskState',
          onDiskState: deployed,
        }
      }),
    )
    const {historic, ephemeral} = studio['_store'].getState()
    expect(ephemeral.coreByProject[projectId]!.loadingState.type).toBe('loaded')
    expect(historic.coreByProject[projectId].revisionHistory).toEqual([
      'deployed',
    ])
    expect(document.body.textContent).not.toContain('conflict')
  })
})
