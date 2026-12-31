import type {ControlField, Controls} from '@unseenco/backstage/controls'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import {BsColor} from './color'
import type {ControlElement} from './ControlElement'
import {el, fromName, ThemedElement} from './ControlElement'
import {BsGradient} from './gradient'
import {BsNumber} from './number'
import {BsSelect, BsText, BsToggle} from './simple'
import {icons} from './styles'

/** The element for each type of prop. */
const elements: Partial<
  Record<ControlField['type'], {tag: string; Element: new () => ControlElement}>
> = {
  number: {tag: 'bs-number', Element: BsNumber},
  rgba: {tag: 'bs-color', Element: BsColor},
  gradient: {tag: 'bs-gradient', Element: BsGradient},
  boolean: {tag: 'bs-toggle', Element: BsToggle},
  stringLiteral: {tag: 'bs-select', Element: BsSelect},
  string: {tag: 'bs-text', Element: BsText},
}

/** The parts of a control that `bs-panel::part()` reaches too. */
const parts =
  'control, label, value, reset, fill, number, switch, options, option, swatch, picker, area, hue, alpha, hex, stops, stop, add, remove'

/**
 * Makes the element for a prop, for a layout of your own: a slider for a number,
 * a picker for a colour. Returns `undefined` for types without one: images,
 * files, paths and custom values.
 *
 * @example
 * ```ts
 * for (const field of panel.fields) {
 *   const control = createControl(field)
 *   if (control) document.querySelector('form').append(control)
 * }
 * ```
 */
export function createControl(field: ControlField): ControlElement | undefined {
  const found = elements[field.type]
  if (!found) return undefined
  const element = new found.Element()
  element.field = field
  return element
}

/**
 * A panel with a control for each prop of `controls()`, under the headings they
 * have in Studio. What's put inside the element comes after them.
 *
 * Attributes: `heading` adds a header that folds the panel and resets all of it,
 * and `collapsed` folds it.
 *
 * @example
 * ```ts
 * const element = document.querySelector('bs-panel')
 * element.controls = controls([orb.props.size, orb.props.color])
 * element.theme = {accent: '#5b6cff'}
 * ```
 */
export class BsPanel extends ThemedElement {
  static readonly observedAttributes = ['heading', 'collapsed']
  protected static readonly early = [
    'theme',
    'controls',
    'heading',
    'collapsed',
  ]
  private _controls: Controls | undefined
  private readonly body = el('div', {class: 'body', part: 'body', id: 'body'})
  private readonly fold = el('button', {
    type: 'button',
    class: 'heading',
    part: 'heading',
    'aria-controls': 'body',
  })
  private readonly resetAll = el(
    'button',
    {type: 'button', class: 'reset-all', part: 'reset-all'},
    'Reset',
  )
  private readonly header = el(
    'header',
    {part: 'header'},
    this.fold,
    this.resetAll,
  )

  constructor() {
    super()
    this.fold.onclick = () => (this.collapsed = !this.collapsed)
    this.resetAll.onclick = (event) => {
      this._controls?.reset()
      if (event.detail === 0) this.fold.focus()
    }
    this.body.append(el('slot'))
    this.root.append(this.body)
  }

  /** What `controls()` returned. */
  get controls(): Controls | undefined {
    return this._controls
  }
  set controls(controls: Controls | undefined) {
    if (controls === this._controls) return
    this._controls = controls
    this.body.replaceChildren(
      ...this.buildGroups(controls?.fields ?? []),
      el('slot'),
    )
    this.follow()
  }

  /** The title at the top. Without one there is no header. */
  get heading(): string {
    return this.getAttribute('heading') ?? ''
  }
  set heading(heading: string) {
    this.setAttribute('heading', heading ?? '')
  }

  /** Whether only the header shows. */
  get collapsed(): boolean {
    return this.hasAttribute('collapsed')
  }
  set collapsed(isCollapsed: boolean) {
    this.toggleAttribute('collapsed', Boolean(isCollapsed))
  }

  attributeChangedCallback(): void {
    const {heading} = this
    const chevron = el('span', {class: 'chevron'})
    chevron.innerHTML = icons.chevron
    this.fold.replaceChildren(heading, chevron)
    if (heading) this.body.before(this.header)
    else this.header.remove()
    // Without a header there'd be no way to unfold it.
    const isFolded = this.collapsed && heading !== ''
    this.body.hidden = isFolded
    this.fold.setAttribute('aria-expanded', String(!isFolded))
  }

  protected subscribe(): VoidFn[] {
    if (!this._controls) return []
    const {fields} = this._controls
    return [
      this._controls.onChange(() => {
        const isSet = fields.some((field) => field.isSet)
        this.resetAll.toggleAttribute('data-shown', isSet)
      }),
    ]
  }

  private buildGroups(fields: ControlField[]): HTMLElement[] {
    const groups: HTMLElement[] = []
    let last: string | undefined
    for (const field of fields) {
      const control = createControl(field)
      if (!control) {
        console.warn(
          `<bs-panel> has no control for "${field.name}", a prop of type "${field.type}". Make one, and put it inside <bs-panel>.`,
        )
        continue
      }
      control.setAttribute('exportparts', parts)
      if (groups.length === 0 || field.group !== last) {
        last = field.group
        const heading = field.group?.split(' / ').map(fromName).join(' / ')
        groups.push(
          heading
            ? el(
                'div',
                {
                  class: 'group',
                  part: 'group',
                  role: 'group',
                  'aria-label': heading,
                },
                el(
                  'div',
                  {class: 'group-heading', part: 'group-heading'},
                  heading,
                ),
              )
            : el('div', {class: 'group', part: 'group'}),
        )
      }
      groups[groups.length - 1].append(control)
    }
    return groups
  }
}

/** Defines the elements, if there's a page and they aren't defined yet. */
export function defineElements(): void {
  if (typeof customElements === 'undefined') return
  const all = [
    ...Object.values(elements),
    {tag: 'bs-panel', Element: BsPanel as new () => HTMLElement},
  ]
  for (const {tag, Element} of all) {
    if (!customElements.get(tag)) customElements.define(tag, Element)
  }
}
