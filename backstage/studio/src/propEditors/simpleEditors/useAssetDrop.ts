import {useEffect, useRef, useState} from 'react'

/**
 * Accepts files dropped onto an asset editor's chip. Listens on the nearest
 * Details chip (`[data-detail-prop-chip]`), or the editor's own root when it
 * isn't in one, and marks it `data-drop` while a file is over it. `accepts`
 * filters the dropped file; `onFile` gets the first accepted file.
 */
export function useAssetDrop(
  root: HTMLElement | null,
  accepts: (file: File) => boolean,
  onFile: (file: File) => void,
): boolean {
  const [dropping, setDropping] = useState(false)
  const latest = useRef({accepts, onFile})
  latest.current = {accepts, onFile}

  useEffect(() => {
    if (!root) return
    const target = root.closest<HTMLElement>('[data-detail-prop-chip]') ?? root

    const hasFiles = (e: DragEvent) =>
      // Inert while a clip drives the prop
      !root.closest('[inert]') &&
      !!e.dataTransfer &&
      Array.from(e.dataTransfer.types).includes('Files')

    const setState = (on: boolean) => {
      setDropping(on)
      if (on) target.setAttribute('data-drop', '')
      else target.removeAttribute('data-drop')
    }

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setState(true)
    }
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return
      // allow the drop
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onDragLeave = (e: DragEvent) => {
      if (e.relatedTarget instanceof Node && target.contains(e.relatedTarget))
        return
      setState(false)
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      e.stopPropagation()
      setState(false)
      const file = Array.from(e.dataTransfer?.files ?? []).find(
        latest.current.accepts,
      )
      if (file) latest.current.onFile(file)
    }

    target.addEventListener('dragenter', onDragEnter)
    target.addEventListener('dragover', onDragOver)
    target.addEventListener('dragleave', onDragLeave)
    target.addEventListener('drop', onDrop)
    return () => {
      target.removeEventListener('dragenter', onDragEnter)
      target.removeEventListener('dragover', onDragOver)
      target.removeEventListener('dragleave', onDragLeave)
      target.removeEventListener('drop', onDrop)
      target.removeAttribute('data-drop')
    }
  }, [root])

  return dropping
}
