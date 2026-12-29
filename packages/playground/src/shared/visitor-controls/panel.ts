import type {ControlField, Controls} from '@unseenco/backstage/controls'

/**
 * The visitor's panel: plain inputs, made from what `controls()` says about
 * each prop. Nothing in here knows it is about a flower.
 */
export function mountPanel(root: HTMLElement, panel: Controls) {
  for (const field of panel.fields) {
    const row = document.createElement('div')
    row.className = 'row'
    row.dataset.type = field.type

    const label = document.createElement('label')
    label.textContent = field.label
    const control = makeControl(field)
    const input = control.matches('input')
      ? control
      : control.querySelector('input')!
    input.id = `control-${field.object}-${field.name}`
    if (input === control) label.htmlFor = input.id

    const undo = document.createElement('button')
    undo.className = 'undo'
    undo.title = 'Undo your change'
    undo.setAttribute('aria-label', `Undo your change to ${field.label}`)
    undo.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M3 6.5l3-3M3 6.5l3 3"/></svg>'
    undo.onclick = () => field.reset()

    row.append(label, undo, control)
    root.append(row)
  }

  // Only a prop the visitor has changed has something to undo.
  panel.onChange(() => {
    root.querySelectorAll<HTMLElement>('.undo').forEach((undo, i) => {
      undo.style.visibility = panel.fields[i].isSet ? '' : 'hidden'
    })
  })
}

function makeControl(field: ControlField): HTMLElement {
  if (field.type === 'stringLiteral') return makeChoice(field)

  const input = document.createElement('input')
  if (field.type === 'boolean') {
    input.type = 'checkbox'
    input.setAttribute('role', 'switch')
    input.onchange = () => field.set(input.checked)
    field.onChange((value: boolean) => (input.checked = value))
    return input
  }

  // The rest take the input's text as it is.
  input.oninput = () => field.set(input.value)
  if (field.type === 'number') {
    input.type = 'range'
    const [min, max] = field.range!
    Object.assign(input, {min, max, step: field.step})
    field.onChange((value: number) => {
      input.value = String(value)
      input.style.setProperty('--fill', String((value - min) / (max - min)))
    })
  } else if (field.type === 'rgba') {
    input.type = 'color'
    field.onChange((value) => (input.value = String(value).slice(0, 7)))
  } else {
    input.type = 'text'
    input.maxLength = 14
    input.spellcheck = false
    field.onChange((value: string) => {
      // Setting the text would move the cursor of someone typing.
      if (input.value !== value) input.value = value
    })
  }
  return input
}

/** One button for each option, as radio inputs so the arrow keys work. */
function makeChoice(field: ControlField): HTMLElement {
  const group = document.createElement('div')
  group.className = 'choice'
  group.setAttribute('role', 'radiogroup')
  group.setAttribute('aria-label', field.label)
  const inputs = field.options!.map(({value, label}) => {
    const option = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'radio'
    input.name = `control-${field.object}-${field.name}`
    input.value = value
    input.onchange = () => field.set(value)
    option.append(input, label)
    group.append(option)
    return input
  })
  field.onChange((value) => {
    for (const input of inputs) input.checked = input.value === value
  })
  return group
}

const palettes = [
  ['#ff5a36', '#ffd166', '#150a18'],
  ['#7aa2ff', '#ff7ad9', '#070b1c'],
  ['#ff86b0', '#ffe27a', '#1a0712'],
  ['#b9f26b', '#ff6b4a', '#07130f'],
  ['#c08bff', '#6bf2e3', '#0d0818'],
  ['#fff1d6', '#ff9b2f', '#1b0f0a'],
]

/** A new value for every prop, from its description alone. */
export function randomise(panel: Controls) {
  const pick = <T>(from: readonly T[]) =>
    from[Math.floor(Math.random() * from.length)]
  const palette = pick(palettes)
  let colours = 0
  for (const field of panel.fields) {
    if (field.isSequenced) continue
    if (field.type === 'number') {
      const [min, max] = field.range!
      const value = min + Math.random() * (max - min)
      field.set(value.toFixed(field.precision))
    } else if (field.type === 'stringLiteral') {
      field.set(pick(field.options!).value)
    } else if (field.type === 'rgba') {
      field.set(palette[colours++ % palette.length])
    }
  }
}
