import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import type {PropTypeConfig_File} from '@unseenco/backstage/propTypes'
import {Package, Trash} from '@unseenco/backstage/studio/uiComponents/icons'
import React, {useCallback, useLayoutEffect, useRef, useState} from 'react'
import styles from './AssetPropEditor.module.css'
import {MIXED} from '@unseenco/backstage/studio/uiComponents/form/BasicNumberInput'
import {useAssetDrop} from './useAssetDrop'
import type {ISimplePropEditorReactProps} from './ISimplePropEditorReactProps'
import type {$FixMe} from '@unseenco/backstage-shared/utils/types'

/** Whether a file has one of the extensions, or there are none to have. */
const isAccepted = (file: File, accept: string[] | undefined): boolean =>
  !accept ||
  accept.some((ext) => file.name.toLowerCase().endsWith(ext.toLowerCase()))

function FilePropEditor({
  propConfig: {accept},
  editingTools,
  value,
  mixed,
  autoFocus,
  hostClickRef,
}: ISimplePropEditorReactProps<PropTypeConfig_File>) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [root, setRoot] = useState<HTMLDivElement | null>(null)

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
      // Mixed ones have no single value to go back to
      if (!mixed) {
        editingTools.permanentlySetValue({type: 'file', id: undefined})
      }
      const fileId = await editingTools.createAsset(file)

      if (!fileId) {
        if (!mixed) editingTools.permanentlySetValue(value)
      } else {
        editingTools.permanentlySetValue({
          type: 'file',
          id: fileId,
        })
      }
    },
    [editingTools, value, mixed],
  )

  const onChange = useCallback(
    async (event: React.ChangeEvent<$FixMe>) => {
      const file = event.target.files[0]
      // a cancelled dialog has no file
      // `accept` is only a filter in the dialog, which people can turn off
      if (file && isAccepted(file, accept)) await upload(file)
      event.target.value = null
    },
    [upload, accept],
  )

  const dropping = useAssetDrop(
    root,
    (file) => isAccepted(file, accept),
    upload,
  )

  const empty = !mixed && !value?.id
  const name = mixed ? MIXED : value?.id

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
        accept={accept?.join(',')}
        onChange={onChange}
        onClick={(e) => e.stopPropagation()}
        autoFocus={autoFocus}
      />
      {empty ? (
        <Tooltip content="Upload file">
          <span className={styles.upl}>
            <Package width={14} height={14} />
            {dropping ? 'Drop to upload' : 'Upload file'}
          </span>
        </Tooltip>
      ) : (
        <>
          <span className={styles.tools}>
            <Tooltip content="Delete file">
              <IconButton
                label="Delete file"
                size="sm"
                className={styles.delete}
                onClick={(e) => {
                  e.stopPropagation()
                  editingTools.permanentlySetValue({
                    type: 'file',
                    id: undefined,
                  })
                }}
              >
                <Trash />
              </IconButton>
            </Tooltip>
            <span className={styles.name} data-mixed={mixed ? '' : undefined}>
              {dropping ? 'Drop to replace' : name}
            </span>
          </span>
          <Tooltip
            content={`${mixed ? MIXED : `"${name}"`} (Click to upload new file)`}
          >
            <span className={styles.thumb} data-icon="">
              <Package />
            </span>
          </Tooltip>
        </>
      )}
    </div>
  )
}

export default FilePropEditor
