import {definePropEditor} from '@unseenco/backstage/studio'
import {addStyle} from './drag'

const css = `
.font-button { display: flex; flex: 1; align-items: center; justify-content: space-between; min-width: 0; font-size: 14px; }
.font-button::after { content: ''; width: 5px; height: 5px; margin: -3px 3px 0; border: solid var(--studio-text-3); border-width: 0 1.5px 1.5px 0; rotate: 45deg; }
.font-menu { position: fixed; inset: auto; width: 168px; box-sizing: border-box; margin: 0; padding: 4px; border: 0; border-radius: var(--studio-radius); background: var(--studio-panel); box-shadow: 0 0 0 1px var(--studio-line-strong), 0 12px 32px rgba(0, 0, 0, 0.45); }
.font-option { display: block; width: 100%; padding: 5px 9px; border: 0; border-radius: var(--studio-r-sm); background: none; color: var(--studio-text); font-size: 19px; line-height: 26px; text-align: left; cursor: pointer; }
.font-option:hover, .font-option:focus-visible { outline: 0; background: var(--studio-hover); }
.font-option[aria-selected='true'] { background: var(--studio-accent-soft); }
`

/** Each font by its name, set in itself. Pointing at one tries it on the page. */
export const fontMenuEditor = definePropEditor<
  string,
  {fonts: Record<string, string>}
>({
  type: 'demo/font',
  mount({node, prop, options, signal}) {
    const fonts = options.fonts ?? {}
    addStyle(node, css)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'bs-button font-button'
    button.ariaHasPopup = 'listbox'
    // A popover is above everything, so the panel can't cut it off.
    const menu = document.createElement('div')
    menu.className = 'font-menu'
    menu.popover = 'auto'
    menu.role = 'listbox'
    button.popoverTargetElement = menu
    node.append(button, menu)

    const items = Object.entries(fonts).map(([name, stack]) => {
      const item = document.createElement('button')
      item.type = 'button'
      item.role = 'option'
      item.className = 'font-option'
      item.textContent = name
      item.style.fontFamily = stack
      item.onclick = () => {
        prop.set(name)
        menu.hidePopover()
      }
      item.onpointerenter = item.onfocus = () => prop.scrub(name)
      menu.append(item)
      return {name, item}
    })

    menu.addEventListener('pointerleave', () => prop.discard(), {signal})
    menu.addEventListener(
      'beforetoggle',
      (event) => {
        if ((event as ToggleEvent).newState === 'closed') prop.discard()
      },
      {signal},
    )
    menu.addEventListener(
      'toggle',
      (event) => {
        if ((event as ToggleEvent).newState === 'closed') return
        // Styles are in Studio's scale, and what is measured isn't.
        const at = button.getBoundingClientRect()
        const scale = at.width / button.offsetWidth
        const {width, height} = menu.getBoundingClientRect()
        const below = at.bottom + 4
        const top = below + height > innerHeight ? at.top - 4 - height : below
        menu.style.left = `${(at.right - width) / scale}px`
        menu.style.top = `${Math.max(4, top) / scale}px`
      },
      {signal},
    )
    menu.addEventListener(
      'keydown',
      (event) => {
        const step = {ArrowUp: -1, ArrowDown: 1}[event.key]
        if (!step) return
        event.preventDefault()
        const now = items.findIndex(({item}) => item.matches(':focus'))
        items[(now + step + items.length) % items.length].item.focus()
      },
      {signal},
    )

    prop.onChange(
      ({value, mixed}) => {
        button.textContent = mixed ? 'Mixed' : value
        button.style.fontFamily = mixed ? '' : (fonts[value] ?? '')
        for (const {name, item} of items) {
          item.setAttribute('aria-selected', String(!mixed && name === value))
        }
      },
      {signal},
    )
  },
})
