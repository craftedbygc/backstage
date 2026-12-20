/*
 * @jest-environment jsdom
 *
 * `@unseenco/backstage/react`'s hooks under React 19's `<Activity>` and
 * StrictMode. It lives in Studio, whose types are React 19 (`packages/react`
 * typechecks against React 18).
 */
import React, {Activity, StrictMode, act} from 'react'
import {createRoot} from 'react-dom/client'
import type {Root} from 'react-dom/client'
import {Atom} from '@unseenco/backstage/dataverse'
import {useVal} from '@unseenco/backstage/react'

const h = React.createElement

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const Count: React.FC<{atom: Atom<{n: number}>}> = ({atom}) =>
  h('span', null, String(useVal(atom.pointer.n)))

describe('useVal', () => {
  it('keeps updating after <Activity> hides and shows it again', async () => {
    const atom = new Atom({n: 1})
    const render = (mode: 'visible' | 'hidden') =>
      root.render(h(Activity, {mode, children: h(Count, {atom})}))

    await act(async () => render('visible'))
    await act(async () => render('hidden'))
    // A change while hidden shows once visible again.
    await act(async () => atom.setByPointer((p) => p.n, 2))
    await act(async () => render('visible'))
    expect(container.textContent).toBe('2')

    // And it's subscribed again.
    await act(async () => atom.setByPointer((p) => p.n, 3))
    expect(container.textContent).toBe('3')
  })

  it('keeps updating under StrictMode', async () => {
    const atom = new Atom({n: 1})
    await act(async () => root.render(h(StrictMode, null, h(Count, {atom}))))
    await act(async () => atom.setByPointer((p) => p.n, 2))
    expect(container.textContent).toBe('2')
  })
})
