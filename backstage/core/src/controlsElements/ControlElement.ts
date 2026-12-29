import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import type {ControlField} from '@unseenco/backstage/controls'
import {addStyles, icons} from './styles'
import {applyControlsTheme} from './theme'
import type {ControlsTheme} from './theme'

/** Nothing to extend on a server, so that importing the elements there is safe. */
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement

/** An element with its own styles, that a theme can change. */
export abstract class ThemedElement extends Base {
  /** Properties that a framework may set before the element is defined. */
  protected static readonly early: string[] = ['theme']
  protected readonly root: ShadowRoot
  private _theme: ControlsTheme = {}
  private _stops: VoidFn[] = []

  constructor() {
    super()
    this.root = this.attachShadow({mode: 'open'})
    addStyles(this.root)
  }

  /** Colours, corners, fonts and sizes. Also takes a Studio theme. */
  get theme(): ControlsTheme {
    return this._theme
  }
  set theme(theme: ControlsTheme | undefined) {
    this._theme = theme ?? {}
    applyControlsTheme(this, this._theme)
  }

  connectedCallback(): void {
    for (const name of (this.constructor as typeof ThemedElement).early) {
      if (!Object.prototype.hasOwnProperty.call(this, name)) continue
      const own = this as unknown as Record<string, unknown>
      const value = own[name]
      delete own[name]
      own[name] = value
    }
    this.follow()
  }

  disconnectedCallback(): void {
    this.unfollow()
  }

  /** What to keep up to date while the element is on the page. */
  protected abstract subscribe(): VoidFn[]

  protected follow(): void {
    this.unfollow()
    if (this.isConnected) this._stops = this.subscribe()
  }

  private unfollow(): void {
    for (const stop of this._stops) stop()
    this._stops = []
  }
}

/** One prop's control. The base of `<bs-number>`, `<bs-color>` and the others. */
export abstract class ControlElement extends ThemedElement {
  protected static readonly early = ['theme', 'field']
  private _field: ControlField | undefined
  private _update: (value: any) => void = () => {}
  private _reset: HTMLButtonElement | undefined

  /** What the element can show. */
  protected abstract accepts(field: ControlField): boolean
  /** Fills the shadow root, and returns what shows a value there. */
  protected abstract build(field: ControlField): (value: any) => void

  /** The prop to control: one of the `fields` of `controls()`. */
  get field(): ControlField | undefined {
    return this._field
  }
  set field(field: ControlField | undefined) {
    if (field === this._field) return
    if (field && !this.accepts(field)) {
      throw new Error(
        `<${this.localName}> can't show "${field.name}", a prop of type "${field.type}". createControl(field) picks the element that can.`,
      )
    }
    this._field = field
    this.root.replaceChildren(
      ...Array.from(this.root.querySelectorAll(':scope > style')),
    )
    this._reset = undefined
    if (field) this._update = this.build(field)
    this.follow()
  }

  focus(options?: FocusOptions): void {
    this.root
      .querySelector<HTMLElement>('input, select, button')
      ?.focus(options)
  }

  protected subscribe(): VoidFn[] {
    const field = this._field
    if (!field) return []
    return [
      field.onChange((value) => {
        this._update(value)
        this._reset?.toggleAttribute('data-shown', field.isSet)
      }),
    ]
  }

  /**
   * A button that takes back the visitor's change, shown when there is one. Add
   * it last: the control itself comes first for the keyboard.
   */
  protected resetButton(field: ControlField): HTMLButtonElement {
    const label = `Reset ${labelOf(field)}`
    this._reset = el(
      'button',
      {class: 'reset', part: 'reset', type: 'button', title: 'Reset'},
      {'aria-label': label},
    )
    this._reset.innerHTML = icons.undo
    this._reset.onclick = (event) => {
      field.reset()
      // It hides itself, which would lose the place of someone using the keys.
      if (event.detail === 0) this.focus()
    }
    return this._reset
  }
}

type Attributes = Record<string, string | number | undefined>

/** Makes an element, with attributes and then children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  ...parts: Array<Attributes | Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  for (const part of parts) {
    if (typeof part === 'string' || part instanceof Node) element.append(part)
    else {
      for (const [name, value] of Object.entries(part)) {
        if (value !== undefined) element.setAttribute(name, String(value))
      }
    }
  }
  return element
}

/** The prop's label. A bare name such as `petalCount` becomes `Petal count`. */
export const labelOf = ({label, name}: ControlField): string =>
  label === name ? fromName(name) : label

export function fromName(name: string): string {
  if (!/^[a-z][a-zA-Z0-9_]*$/.test(name)) return name
  const words = name
    .replace(/_+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
  return words[0].toUpperCase() + words.slice(1)
}

export const makeLabel = (field: ControlField) =>
  el('span', {class: 'label', part: 'label'}, labelOf(field))

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))
