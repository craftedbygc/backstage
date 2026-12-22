/** A small code view for the state file: colours, line numbers, changed lines. */
const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const get = (value: unknown, key: string) =>
  isObject(value) ? value[key] : undefined

/** How many values in `next` are new or different from the ones in `saved`. */
export function countChanges(next: unknown, saved: unknown): number {
  if (!isObject(next)) return next === saved ? 0 : 1
  return Object.keys(next).reduce(
    (sum, key) => sum + countChanges(next[key], get(saved, key)),
    0,
  )
}

/** Keyframes run to hundreds of lines, so they start folded, as in an editor. */
let unfolded = false

export function renderJson(pre: HTMLElement, next: unknown, saved: unknown) {
  const lines: Array<{html: string; changed: boolean}> = []

  const write = (
    value: unknown,
    before: unknown,
    indent: number,
    key: string,
    comma: string,
  ) => {
    const start =
      ' '.repeat(indent * 2) +
      (key
        ? `<span class="k">"${escape(key)}"</span><span class="p">: </span>`
        : '')
    if (!isObject(value)) {
      const kind = typeof value === 'string' ? 's' : 'n'
      lines.push({
        html: `${start}<span class="${kind}">${escape(
          JSON.stringify(value),
        )}</span><span class="p">${comma}</span>`,
        changed: value !== before,
      })
      return
    }
    const isArray = Array.isArray(value)
    const [open, close] = isArray ? '[]' : '{}'
    if (key === 'sequencesById' && !unfolded) {
      const count = JSON.stringify(value, null, 2).split('\n').length
      lines.push({
        html: `${start}<button class="fold pg-focus">${open} ${count} lines ${close}</button><span class="p">${comma}</span>`,
        changed: countChanges(value, before) > 0,
      })
      return
    }
    lines.push({
      html: `${start}<span class="p">${open}</span>`,
      changed: !before,
    })
    const keys = Object.keys(value)
    keys.forEach((child, i) =>
      write(
        (value as Record<string, unknown>)[child],
        get(before, child),
        indent + 1,
        isArray ? '' : child,
        i < keys.length - 1 ? ',' : '',
      ),
    )
    lines.push({
      html: `${' '.repeat(indent * 2)}<span class="p">${close}${comma}</span>`,
      changed: !before,
    })
  }
  write(next, saved, 0, '', '')

  pre.innerHTML = lines
    .map(
      ({html, changed}, i) =>
        `<span class="line" data-n="${i + 1}"${
          changed ? ' data-changed' : ''
        }>${html}</span>`,
    )
    .join('')
  pre.querySelector('.fold')?.addEventListener('click', () => {
    unfolded = true
    renderJson(pre, next, saved)
  })

  // Follow the edit, so a drag is visible even in a long file.
  const changed = pre.querySelector<HTMLElement>('[data-changed]')
  if (!changed) return
  const top = changed.offsetTop - pre.offsetTop
  if (top < pre.scrollTop || top > pre.scrollTop + pre.clientHeight - 60) {
    pre.scrollTop = top - pre.clientHeight / 3
  }
}
