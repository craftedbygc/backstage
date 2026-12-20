import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import type {PropTypeConfig_Image} from '@unseenco/backstage/propTypes'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'
import {AddImage, Trash} from '@unseenco/backstage/studio/uiComponents/icons'
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import styles from './AssetPropEditor.module.css'
import {useAssetDrop} from './useAssetDrop'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'

const acceptsImage = (file: File) =>
  file.type.startsWith('image/') || /\.hdr$/i.test(file.name)

function ImagePropEditor({
  editingTools,
  value,
  autoFocus,
  hostClickRef,
}: ISimplePropEditorReactProps<PropTypeConfig_Image>) {
  const [previewUrl, setPreviewUrl] = useState<string>()
  const inputRef = useRef<HTMLInputElement>(null)
  const [root, setRoot] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    if (value) {
      setPreviewUrl(editingTools.getAssetUrl(value))
    } else {
      setPreviewUrl(undefined)
    }
  }, [value])

  const openFileDialog = useCallback(() => {
    inputRef.current?.click()
  }, [])

  useLayoutEffect(() => {
    if (!hostClickRef) return
    hostClickRef.current = openFileDialog
    return () => {
      hostClickRef.current = null
    }
  }, [hostClickRef, openFileDialog])

  const upload = useCallback(
    async (file: File) => {
      editingTools.permanentlySetValue({type: 'image', id: undefined})
      const imageId = await editingTools.createAsset(file)

      if (!imageId) {
        editingTools.permanentlySetValue(value)
      } else {
        editingTools.permanentlySetValue({
          type: 'image',
          id: imageId,
        })
      }
    },
    [editingTools, value],
  )

  const onChange = useCallback(
    async (event: React.ChangeEvent<$FixMe>) => {
      const file = event.target.files[0]
      // a cancelled dialog has no file
      if (file) await upload(file)
      event.target.value = null
    },
    [upload],
  )

  const dropping = useAssetDrop(root, acceptsImage, upload)

  const empty = !value?.id

  return (
    <div
      ref={setRoot}
      className={styles.root}
      data-drop={dropping ? '' : undefined}
      onClick={(e) => {
        e.stopPropagation()
        openFileDialog()
      }}
    >
      <input
        ref={inputRef}
        className={styles.input}
        type="file"
        onChange={onChange}
        onClick={(e) => e.stopPropagation()}
        accept="image/*,.hdr"
        autoFocus={autoFocus}
      />
      {empty ? (
        <Tooltip content="Upload image">
          <span className={styles.upl}>
            <AddImage />
            {dropping ? 'Drop to upload' : 'Upload image'}
          </span>
        </Tooltip>
      ) : (
        <>
          <span className={styles.tools}>
            <Tooltip content="Delete image">
              <IconButton
                label="Delete image"
                size="sm"
                className={styles.delete}
                onClick={(e) => {
                  e.stopPropagation()
                  editingTools.permanentlySetValue({
                    type: 'image',
                    id: undefined,
                  })
                }}
              >
                <Trash />
              </IconButton>
            </Tooltip>
            <span className={styles.name}>
              {dropping ? 'Drop to replace' : value.id}
            </span>
          </span>
          <Tooltip content={`"${value.id}" (Click to upload new image)`}>
            <span className={styles.thumb}>
              {previewUrl ? <img src={previewUrl} alt="" /> : null}
            </span>
          </Tooltip>
        </>
      )}
    </div>
  )
}

export default ImagePropEditor
