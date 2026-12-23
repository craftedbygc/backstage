import type React from 'react'
import {createContext, useContext, useLayoutEffect, useState} from 'react'

/**
 * What the toolbar gives up as it runs out of room, first to last:
 *
 * - `connect`: Connect Claude becomes an icon
 * - `unsaved`: "12 unsaved changes" becomes "12"
 * - `panes`: Details and Versions become icons
 * - `save`: Save version becomes an icon
 * - `names`: the breadcrumb keeps only the sheet; extensions' text labels are
 *   cut short
 * - `crumbs`: the breadcrumb goes
 * - `publish`: Publish becomes an icon
 * - `devices`: the page size menu goes
 *
 * The steps taken are listed in the toolbar's `data-collapse` attribute, and
 * toolbar.module.css does the hiding.
 */
export const collapseSteps = [
  'connect',
  'unsaved',
  'panes',
  'save',
  'names',
  'crumbs',
  'publish',
  'devices',
] as const

type CollapseStep = (typeof collapseSteps)[number]

/** How many steps it takes before `fits` says yes; all of them if it never does. */
export function countStepsToFit(fits: (steps: number) => boolean): number {
  let steps = 0
  while (steps < collapseSteps.length && !fits(steps)) steps++
  return steps
}

/** How many of `collapseSteps` the toolbar has taken. */
export const ToolbarCollapseContext = createContext(0)

/**
 * Whether the toolbar around this component has taken a step, e.g. to name a
 * button in its tooltip once its label is hidden. Don't render different
 * content from this: the toolbar measures itself with every label in place,
 * so hide things in CSS.
 */
export function useIsCollapsed(step: CollapseStep): boolean {
  return useContext(ToolbarCollapseContext) > collapseSteps.indexOf(step)
}

/**
 * Collapses the toolbar until it fits its width, starting from nothing
 * collapsed each time, so labels come back as soon as there's room. Returns
 * how many steps it took.
 *
 * What's in the toolbar is open-ended (extensions' tools, project names,
 * counts), so fixed breakpoints can't work: it measures.
 */
export function useToolbarCollapse(
  ref: React.RefObject<HTMLElement | null>,
): number {
  const [steps, setSteps] = useState(0)

  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return

    const measure = () => {
      // The breadcrumb can't shrink while measuring, so not fitting shows as
      // overflow.
      root.dataset.measuring = ''
      const taken = countStepsToFit((n) => {
        root.dataset.collapse = collapseSteps.slice(0, n).join(' ')
        return root.scrollWidth <= root.clientWidth
      })
      root.dataset.collapse = collapseSteps.slice(0, taken).join(' ')
      delete root.dataset.measuring
      setSteps(taken)
    }

    measure()

    // Both run before the next paint, so nothing is seen overflowing.
    const resizes =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(measure)
    resizes?.observe(root)
    // Buttons that come and go, and text that changes. Not attributes:
    // measuring sets some.
    const changes = new MutationObserver(measure)
    changes.observe(root, {
      childList: true,
      characterData: true,
      subtree: true,
    })

    // Text gets a new width once Studio's font is in.
    let stopped = false
    void root.ownerDocument.fonts?.ready.then(() => {
      if (!stopped) measure()
    })

    return () => {
      stopped = true
      resizes?.disconnect()
      changes.disconnect()
    }
  }, [])

  return steps
}
