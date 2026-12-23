import type {Object3D, Texture} from 'three'
import type {Dom} from './sceneInspectorDom'
import {
  applyChannel,
  captureTextureLevel,
  getPreviewAvailability,
  getPreviewLevels,
  levelSize,
} from './sceneInspectorTexturePreview'
import type {
  PreviewChannel,
  PreviewPixels,
} from './sceneInspectorTexturePreview'
import {
  collectSceneTextures,
  describeTextureFormat,
  estimateTextureBytes,
  formatMegabytes,
  formatTextureSize,
  getTextureSize,
  textureDisplayName,
} from './textureInspection'
import type {SceneTexture} from './textureInspection'
import type {ThreejsRenderer} from './types'

// The inspector's "Textures" view: every texture in the scene, largest GPU
// memory first, and a viewer for one of them.

export type TexturesViewDeps = {
  dom: Dom
  renderer: ThreejsRenderer
  getScene: () => Object3D
}

export type TexturesView = {
  element: HTMLElement
  /** Rebuilds the list when the scene's textures changed. */
  update(): void
  open(texture: unknown): void
  isViewing(): boolean
  dispose(): void
}

const CHANNELS: {id: PreviewChannel; label: string}[] = [
  {id: 'rgb', label: 'RGB'},
  {id: 'r', label: 'R'},
  {id: 'g', label: 'G'},
  {id: 'b', label: 'B'},
  {id: 'a', label: 'A'},
]

const MAX_USES_SHOWN = 2

function listKey(entries: SceneTexture[]): string {
  return entries
    .map(
      (e) =>
        `${e.name}|${e.bytes}|${e.size.width}x${e.size.height}|${e.usedBy.join(',')}`,
    )
    .join('\n')
}

export function createTexturesView({
  dom,
  renderer,
  getScene,
}: TexturesViewDeps): TexturesView {
  const {el, button} = dom
  const element = el('div', 'bs3-pane')
  element.style.flex = '1 1 0'
  element.style.display = 'flex'
  element.style.flexDirection = 'column'

  const listPane = el('div', 'bs3-pane')
  listPane.style.flex = '1 1 0'
  const head = el('div', 'bs3-texhead')
  const list = el('div', 'bs3-texlist')
  listPane.append(head, list)

  const viewer = el('div', 'bs3-viewer')
  viewer.hidden = true
  element.append(listPane, viewer)

  let lastKey: string | null = null
  let disposed = false

  // --- list ---------------------------------------------------------------
  const rebuild = (entries: SceneTexture[], totalBytes: number) => {
    head.textContent = `${entries.length} ${
      entries.length === 1 ? 'texture' : 'textures'
    } · ${formatMegabytes(totalBytes)} estimated`
    if (!entries.length) {
      list.replaceChildren(el('div', 'bs3-empty', 'No textures in this scene.'))
      return
    }
    const items = entries.map((entry) => {
      const item = el('button', 'bs3-tex')
      item.type = 'button'
      item.title = entry.usedBy.join('\n')
      const top = el('div', 'bs3-tex-top')
      top.append(el('span', undefined, entry.name))
      top.append(el('span', 'bs3-tex-mb', formatMegabytes(entry.bytes)))
      const facts = [
        formatTextureSize(entry.size),
        entry.format,
        entry.colorSpace,
      ].filter(Boolean)
      const shown = entry.usedBy.slice(0, MAX_USES_SHOWN).join(', ')
      const more = entry.usedBy.length - MAX_USES_SHOWN
      item.append(
        top,
        el('div', 'bs3-tex-sub', facts.join(' · ')),
        el('div', 'bs3-tex-sub', more > 0 ? `${shown} +${more} more` : shown),
      )
      item.addEventListener('click', () => open(entry.texture))
      return item
    })
    list.replaceChildren(...items)
  }

  const update = () => {
    if (disposed || !viewer.hidden) return
    const {textures, totalBytes} = collectSceneTextures(getScene())
    const key = listKey(textures)
    if (key === lastKey) return
    lastKey = key
    rebuild(textures, totalBytes)
  }

  // --- viewer -------------------------------------------------------------
  let current: Texture | null = null
  let level = 0
  let channel: PreviewChannel = 'rgb'
  let requestId = 0
  const cache = new Map<number, PreviewPixels>()

  const close = () => {
    requestId++
    current = null
    cache.clear()
    viewer.hidden = true
    viewer.replaceChildren()
    listPane.hidden = false
    lastKey = null
    update()
  }

  const open = (texture: unknown) => {
    if (disposed) return
    current = texture as Texture
    level = getPreviewLevels(current).min
    channel = 'rgb'
    cache.clear()
    listPane.hidden = true
    viewer.hidden = false
    renderViewer()
  }

  function renderViewer() {
    const texture = current
    if (!texture) return
    const availability = getPreviewAvailability(texture)
    const size = getTextureSize(texture)
    const levels = getPreviewLevels(texture)

    const back = button('← Textures', close)
    const title = el(
      'div',
      'bs3-viewer-title',
      textureDisplayName(texture, 'Texture'),
    )
    title.title = title.textContent ?? ''
    const bar = el('div', 'bs3-viewer-bar')
    bar.append(back, title)

    const controls = el('div', 'bs3-viewer-ctl')
    const stage = el('div', 'bs3-viewer-stage')
    const info = el('div', 'bs3-viewer-info')

    const infoLines = [
      formatTextureSize(size),
      describeTextureFormat(texture),
      (texture as {colorSpace?: string}).colorSpace || 'no colour space',
      formatMegabytes(estimateTextureBytes(texture)),
    ].filter(Boolean)
    info.textContent = infoLines.join(' · ')

    if (!availability.ok) {
      stage.append(el('div', 'bs3-note', availability.message))
      viewer.replaceChildren(bar, stage, info)
      return
    }

    // Channels
    const seg = el('div', 'bs-segmented')
    seg.setAttribute('role', 'group')
    seg.setAttribute('aria-label', 'Channel')
    const channelButtons = CHANNELS.map(({id, label}) => {
      const b = el('button', 'bs-segmented-option', label)
      b.type = 'button'
      b.addEventListener('click', () => {
        channel = id
        sync()
        void draw()
      })
      b.setAttribute('aria-pressed', String(id === channel))
      seg.append(b)
      return b
    })

    // Mip level
    const stepper = el('div', 'bs3-step')
    const down = button('−', () => setLevel(level - 1))
    down.setAttribute('aria-label', 'Previous mip level')
    const up = button('+', () => setLevel(level + 1))
    up.setAttribute('aria-label', 'Next mip level')
    const levelLabel = el('span')
    stepper.append(down, levelLabel, up)
    stepper.hidden = levels.max <= levels.min

    controls.append(seg, stepper)

    const canvas = el('canvas')
    stage.append(canvas)
    viewer.replaceChildren(bar, controls, stage, info)

    const status = el('div', 'bs3-note')
    status.hidden = true
    stage.append(status)

    const sync = () => {
      channelButtons.forEach((b, i) =>
        b.setAttribute('aria-pressed', String(CHANNELS[i].id === channel)),
      )
      const {width, height} = levelSize(texture, level)
      levelLabel.textContent = `Mip ${level} · ${width} × ${height}`
      down.disabled = level <= levels.min
      up.disabled = level >= levels.max
    }

    const draw = async () => {
      const id = ++requestId
      const showMessage = (message: string) => {
        canvas.hidden = true
        status.hidden = false
        status.textContent = message
      }
      let pixels = cache.get(level)
      if (!pixels) {
        showMessage('Reading texture…')
        try {
          pixels = await captureTextureLevel(renderer, texture, level)
        } catch {
          if (id === requestId && !disposed)
            showMessage('Couldn’t read this texture')
          return
        }
        if (id !== requestId || disposed) return
        cache.set(level, pixels)
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) return showMessage('Couldn’t read this texture')
      canvas.width = pixels.width
      canvas.style.maxWidth = `${pixels.width * 8}px`
      canvas.height = pixels.height
      const out = applyChannel(
        pixels.data,
        pixels.width,
        pixels.height,
        channel,
      )
      ctx.putImageData(
        new ImageData(out as never, pixels.width, pixels.height),
        0,
        0,
      )
      canvas.hidden = false
      status.hidden = true
    }

    const setLevel = (next: number) => {
      level = Math.min(levels.max, Math.max(levels.min, next))
      sync()
      void draw()
    }

    sync()
    void draw()
  }

  return {
    element,
    update,
    open,
    isViewing: () => !viewer.hidden,
    dispose() {
      disposed = true
      requestId++
      current = null
      cache.clear()
      element.remove()
    },
  }
}

// Used by the details section: a one-line summary of a texture.
export function summariseTexture(texture: unknown): string {
  const size = formatTextureSize(getTextureSize(texture))
  return [
    size,
    describeTextureFormat(texture),
    formatMegabytes(estimateTextureBytes(texture)),
  ].join(' · ')
}
