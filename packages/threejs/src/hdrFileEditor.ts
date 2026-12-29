import type {PropEditorDefinition} from '@unseenco/backstage/studio'
import type {FileValue} from './environmentMap'
import {HDR_FILE_TYPE} from './hdrFile'
import {loadHdrPreview} from './hdrPreview'

const css = `
.bs3-hdr { display: flex; flex: 1; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; height: 100%; padding: 0; border: 0; background: none; color: var(--studio-text-3); font: inherit; cursor: pointer; }
.bs3-hdr:focus-visible, .bs3-hdr-clear:focus-visible { outline: 1.5px solid var(--studio-accent-line); outline-offset: -1px; border-radius: var(--studio-r-sm); }
.bs3-hdr[data-file] { color: var(--studio-text); }
.bs3-hdr[data-error] { color: var(--studio-danger); }
.bs3-hdr span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bs3-hdr canvas { flex: none; width: 40px; height: 20px; border-radius: 4px; box-shadow: 0 0 0 1px var(--studio-line-strong); }
.bs3-hdr-clear { flex: none; display: none; width: 18px; height: 18px; padding: 0; border: 0; background: none; color: var(--studio-text-3); font: inherit; cursor: pointer; }
.bs3-hdr-clear:hover { color: var(--studio-text); }
.bs3-hdr[data-file] + .bs3-hdr-clear { display: block; }
`

const isHdr = (file: File) => /\.hdr$/i.test(file.name)

/** Picks, drops, previews and clears the file of an {@link hdrFile} prop. */
export const hdrFileEditor: PropEditorDefinition<FileValue> = {
  type: HDR_FILE_TYPE,
  mount({node, prop, signal}) {
    const style = document.createElement('style')
    style.textContent = css
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.hdr'
    input.hidden = true
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'bs3-hdr'
    const name = document.createElement('span')
    const canvas = document.createElement('canvas')
    button.append(name, canvas)
    const clear = document.createElement('button')
    clear.type = 'button'
    clear.className = 'bs3-hdr-clear'
    clear.textContent = '×'
    clear.ariaLabel = clear.title = 'Remove file'
    node.append(style, input, button, clear)

    const upload = async (file: File) => {
      const id = await prop.uploadAsset(file)
      if (id && !signal.aborted) prop.set({type: 'file', id})
    }

    button.onclick = () => input.click()
    clear.onclick = () => prop.set({type: 'file', id: ''})
    input.onchange = () => {
      const file = input.files?.[0]
      input.value = ''
      if (file && isHdr(file)) void upload(file)
    }

    // The whole row, as for Studio's own file props: a file dropped beside the
    // control would open in the browser instead.
    const row = node.closest<HTMLElement>('[data-detail-prop-chip]') ?? node
    const onDrag = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      row.toggleAttribute('data-drop', event.type === 'dragover')
      if (event.type !== 'drop') return
      event.stopPropagation()
      const file = Array.from(event.dataTransfer.files).find(isHdr)
      if (file) void upload(file)
    }
    for (const type of ['dragover', 'dragleave', 'drop'] as const) {
      row.addEventListener(type, onDrag, {signal})
    }

    let shownUrl: string | undefined
    const show = (text: string, state?: 'file' | 'error') => {
      name.textContent = text
      button.title = state === 'file' ? `${text} (click to replace)` : text
      button.toggleAttribute('data-file', state !== undefined)
      button.toggleAttribute('data-error', state === 'error')
    }
    prop.onChange(
      ({value, mixed}) => {
        const url = mixed || !value.id ? undefined : prop.getAssetUrl(value)
        canvas.hidden = true
        shownUrl = url
        if (mixed) return show('Mixed')
        if (!value.id) return show('Upload .hdr')
        const {id} = value
        show(id, 'file')
        if (!url) return
        loadHdrPreview(url).then(
          ({width, height, data}) => {
            if (shownUrl !== url || signal.aborted) return
            canvas.width = width
            canvas.height = height
            const pixels = new ImageData(width, height)
            pixels.data.set(data)
            canvas.getContext('2d')?.putImageData(pixels, 0, 0)
            canvas.hidden = false
          },
          () => {
            if (shownUrl === url) show(`Can’t read ${id}`, 'error')
          },
        )
      },
      {signal},
    )

    return () => row.removeAttribute('data-drop')
  },
}
