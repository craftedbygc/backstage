/*
 * @jest-environment jsdom
 */
import {
  adoptStudioStyles,
  getStudioStyles,
  registerStudioStyles,
} from './styleRegistry'

// jsdom has no constructable style sheets, so this covers the `<style>`
// fallback; the adoptedStyleSheets path is checked in the playground.
const styleText = (root: ShadowRoot) =>
  Array.from(root.querySelectorAll('style[data-studio-styles]')).map(
    (el) => `${(el as HTMLElement).dataset.studioStyles}:${el.textContent}`,
  )

function makeRoot() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  return host.attachShadow({mode: 'open'})
}

describe('studio style registry', () => {
  test('sheets registered before and after adopting reach the root, in order', () => {
    registerStudioStyles('test-a', '.a{color:red}')
    const root = makeRoot()
    const detach = adoptStudioStyles(root)
    registerStudioStyles('test-b', '.b{color:blue}')

    const text = styleText(root)
    expect(text.indexOf('test-a:.a{color:red}')).toBeGreaterThan(-1)
    expect(text.indexOf('test-b:.b{color:blue}')).toBeGreaterThan(
      text.indexOf('test-a:.a{color:red}'),
    )
    detach()
  })

  test('registering an id again replaces its CSS in place', () => {
    const root = makeRoot()
    const detach = adoptStudioStyles(root)
    registerStudioStyles('test-c', '.c{color:red}')
    registerStudioStyles('test-c', '.c{color:green}')

    expect(getStudioStyles('test-c')).toBe('.c{color:green}')
    expect(styleText(root).filter((t) => t.startsWith('test-c:'))).toEqual([
      'test-c:.c{color:green}',
    ])
    detach()
  })

  test('a root keeps its sheets until its last user detaches', () => {
    registerStudioStyles('test-d', '.d{}')
    const root = makeRoot()
    const detachA = adoptStudioStyles(root)
    const detachB = adoptStudioStyles(root)

    detachA()
    detachA()
    expect(styleText(root)).toContain('test-d:.d{}')

    detachB()
    expect(styleText(root)).toEqual([])
  })
})
