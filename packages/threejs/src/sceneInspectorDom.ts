// Small DOM helpers shared by the scene inspector's parts. Text always goes
// through `textContent`; `icon` takes our own static SVG strings only.

export type Dom = ReturnType<typeof createDom>

export function createDom(doc: Document) {
  const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
  ): HTMLElementTagNameMap[K] => {
    const element = doc.createElement(tag)
    if (className) element.className = className
    if (text !== undefined) element.textContent = text
    return element
  }

  const icon = (svg: string): HTMLSpanElement => {
    const span = el('span')
    span.style.display = 'contents'
    span.innerHTML = svg // static SVG strings only
    return span
  }

  /** A small text button: Studio's ghost button, sized by `bs3-tool`. */
  const button = (label: string, onClick: () => void): HTMLButtonElement => {
    const b = el('button', 'bs-button bs3-tool', label)
    b.type = 'button'
    b.dataset.variant = 'ghost'
    b.addEventListener('click', onClick)
    return b
  }

  const kv = (
    parent: HTMLElement,
    label: string,
    value: string,
    mono = false,
  ): HTMLElement => {
    const row = el('div', 'bs3-kv')
    const v = el('div', 'bs3-v', value)
    if (mono) v.dataset.mono = ''
    row.append(el('div', 'bs3-k', label), v)
    parent.append(row)
    return v
  }

  return {doc, el, icon, button, kv}
}
