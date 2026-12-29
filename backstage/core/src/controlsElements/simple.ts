import type {ControlField} from '@unseenco/backstage/controls'
import {ControlElement, el, labelOf, makeLabel} from './ControlElement'
import {icons} from './styles'

/** On or off. */
export class BsToggle extends ControlElement {
  protected accepts = (field: ControlField) => field.type === 'boolean'

  protected build(field: ControlField) {
    const input = el('input', {
      type: 'checkbox',
      role: 'switch',
      class: 'cover',
      'aria-label': labelOf(field),
    })
    input.onchange = () => field.set(input.checked)
    this.root.append(
      el(
        'div',
        {class: 'row', part: 'control'},
        input,
        makeLabel(field),
        el('span', {class: 'switch', part: 'switch'}),
        this.resetButton(field),
      ),
    )
    return (value: boolean) => {
      input.checked = value
    }
  }
}

/** Text. */
export class BsText extends ControlElement {
  protected accepts = (field: ControlField) => field.type === 'string'

  protected build(field: ControlField) {
    const input = el('input', {
      type: 'text',
      id: 'input',
      part: 'value',
      autocomplete: 'off',
      spellcheck: 'false',
    })
    input.oninput = () => field.set(input.value)
    this.root.append(
      el(
        'div',
        {class: 'row text', part: 'control'},
        el(
          'label',
          {class: 'label', part: 'label', for: 'input'},
          labelOf(field),
        ),
        input,
        this.resetButton(field),
      ),
    )
    return (value: string) => {
      // Setting the same text would still move the cursor of someone typing.
      if (input.value !== value) input.value = value
    }
  }
}

/** One of a few options: a row of buttons, or a menu. The prop's `as` decides. */
export class BsSelect extends ControlElement {
  protected accepts = (field: ControlField) => field.type === 'stringLiteral'

  protected build(field: ControlField) {
    return field.as === 'switch' ? this.buildRow(field) : this.buildMenu(field)
  }

  private buildRow(field: ControlField) {
    const inputs = field.options!.map(({value}) => {
      const input = el('input', {type: 'radio', name: 'option', value})
      input.onchange = () => field.set(value)
      return input
    })
    this.root.append(
      el(
        'div',
        {
          class: 'row choice',
          part: 'control',
          role: 'radiogroup',
          'aria-label': labelOf(field),
        },
        makeLabel(field),
        el(
          'div',
          {class: 'options', part: 'options'},
          ...field.options!.map(({label}, i) =>
            el('label', {part: 'option'}, inputs[i], label),
          ),
        ),
        this.resetButton(field),
      ),
    )
    return (value: string) => {
      for (const input of inputs) input.checked = input.value === value
    }
  }

  private buildMenu(field: ControlField) {
    const menu = el(
      'select',
      {class: 'cover', 'aria-label': labelOf(field)},
      ...field.options!.map(({value, label}) => el('option', {value}, label)),
    )
    menu.onchange = () => field.set(menu.value)
    const shown = el('span', {class: 'value', part: 'value'})
    const chevron = el('span', {class: 'chevron'})
    chevron.innerHTML = icons.chevron
    this.root.append(
      el(
        'div',
        {class: 'row menu', part: 'control'},
        menu,
        makeLabel(field),
        shown,
        chevron,
        this.resetButton(field),
      ),
    )
    return (value: string) => {
      menu.value = value
      shown.textContent =
        field.options!.find((option) => option.value === value)?.label ?? value
    }
  }
}
