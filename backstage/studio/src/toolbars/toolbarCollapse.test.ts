import {collapseSteps, countStepsToFit} from './toolbarCollapse'

/** A toolbar whose labels take `widths[i]` px until step i hides them. */
const toolbar = (fixed: number, widths: number[]) => (steps: number) =>
  fixed + widths.slice(steps).reduce((sum, w) => sum + w, 0)

describe('countStepsToFit', () => {
  const width = toolbar(700, [100, 110, 80, 130, 70, 55])

  it('takes no steps when everything fits', () => {
    expect(countStepsToFit((n) => width(n) <= 1245)).toBe(0)
  })

  it('takes only as many steps as it needs', () => {
    expect(countStepsToFit((n) => width(n) <= 1244)).toBe(1)
    expect(countStepsToFit((n) => width(n) <= 1000)).toBe(3)
  })

  it('stops after the last step when nothing helps', () => {
    expect(countStepsToFit((n) => width(n) <= 10)).toBe(collapseSteps.length)
  })
})
