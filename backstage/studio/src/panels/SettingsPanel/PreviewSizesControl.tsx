import React from 'react'
import {DEV_SERVER_PROJECT_SETTINGS} from '@unseenco/backstage-shared/devServerProtocol'
import type {PreviewSizes} from '@unseenco/backstage-shared/devServerProtocol'
import {
  Button,
  IconButton,
  Tooltip,
} from '@unseenco/backstage/studio/primitives'
import {
  ArrowClockwise,
  Trash,
} from '@unseenco/backstage/studio/uiComponents/icons'
import {
  CommitInput,
  SizeInputs,
} from '@unseenco/backstage/studio/devicePreview/SizeInputs'
import {
  builtInSizes,
  listPresets,
  presetId,
  renamePreset,
  withPreset,
} from '@unseenco/backstage/studio/devicePreview/previewDevices'
import styles from './SettingsPanel.module.css'

const {maxNameLength, maxCount} = DEV_SERVER_PROJECT_SETTINGS.previewSizes

/**
 * The sizes a page can be previewed at: those from elsewhere (`inherited`),
 * whose size can be changed here, and those this setting adds.
 */
export const PreviewSizesControl: React.FC<{
  /** This setting's own sizes. */
  value: PreviewSizes
  /** The project's, when `value` is yours. */
  inherited?: PreviewSizes
  /** Left out where the setting can't be changed. */
  onChange?: (value: PreviewSizes) => void
}> = ({value, inherited = {}, onChange}) => {
  const inheritedPresets = listPresets(builtInSizes, inherited)
  const presets = listPresets(builtInSizes, inherited, value)
  const ownNames = Object.keys(value)

  const parseName = (id: string) => (text: string) => {
    const name = text.trim()
    const taken = presets.some((p) => p.id !== id && p.id === presetId(name))
    return name && name.length <= maxNameLength && !taken ? name : undefined
  }

  const add = () => {
    let number = 1
    const taken = (n: number) => presets.some((p) => p.id === `size ${n}`)
    while (taken(number)) number++
    onChange?.({...value, [`Size ${number}`]: {width: 1280, height: 800}})
  }

  return (
    <div className={styles.sizes}>
      {presets.map((preset) => {
        const {id, label, width, height} = preset
        const from = inheritedPresets.find((p) => p.id === id)
        const ownName = ownNames.find((name) => presetId(name) === id)
        if (!onChange) {
          return (
            <div key={id} className={styles.size}>
              <span className={styles.sizeName}>{label}</span>
              <span className={styles.fixed}>{`${width} × ${height}`}</span>
            </div>
          )
        }
        const undo = from
          ? {
              label: `Reset ${label}`,
              tip: `Back to ${from.width} × ${from.height}`,
            }
          : {label: `Remove ${label}`, tip: 'Remove'}
        return (
          <div key={id} className={styles.size}>
            {from || ownName === undefined ? (
              <span className={styles.sizeName}>{label}</span>
            ) : (
              <CommitInput
                aria-label={`Name of ${label}`}
                wrapperClassName={styles.sizeNameField}
                value={label}
                parse={parseName(id)}
                onCommit={(name) =>
                  onChange(renamePreset(value, ownName, name))
                }
              />
            )}
            <SizeInputs
              label={label}
              size={{width, height}}
              onChange={(size) =>
                onChange(withPreset(value, label, size, from))
              }
            />
            <span className={styles.sizeUndo}>
              {ownName !== undefined && (
                <Tooltip content={undo.tip}>
                  <IconButton
                    size="sm"
                    label={undo.label}
                    onClick={() =>
                      onChange(withPreset(value, label, undefined))
                    }
                  >
                    {from ? <ArrowClockwise /> : <Trash />}
                  </IconButton>
                </Tooltip>
              )}
            </span>
          </div>
        )
      })}
      {onChange && ownNames.length < maxCount && (
        <Button className={styles.addSize} onClick={add}>
          Add a size
        </Button>
      )}
    </div>
  )
}
