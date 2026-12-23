import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {useVal} from '@unseenco/backstage/react'
import React, {useMemo, useRef, useState} from 'react'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {TextInput} from '@unseenco/backstage/studio/primitives/Field/Field'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {
  Menu,
  MenuHeader,
  MenuItem,
} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {
  Popover,
  PopoverFoot,
} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import type {IContextMenuItem} from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/useContextMenu'
import {Plus} from '@unseenco/backstage/studio/uiComponents/icons'
import {
  createObject,
  objectNameError,
  suggestObjectName,
} from '@unseenco/backstage/studio/utils/createdObjects'
import styles from './OutlinePanel.module.css'

const NewObjectForm: React.FC<{
  sheet: Sheet
  factoryName: string
  inputRef: React.RefObject<HTMLInputElement | null>
  onClose: () => void
}> = ({sheet, factoryName, inputRef, onClose}) => {
  const [name, setName] = useState(() => suggestObjectName(sheet, factoryName))
  const error = objectNameError(sheet, factoryName, name)

  // Keep keys away from Studio's shortcuts. That also keeps Escape from
  // reaching the popover, so close here.
  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.type === 'keydown' && e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <form
      data-testid="NewObject-Form"
      onKeyDown={onKey}
      onKeyUp={onKey}
      onSubmit={(e) => {
        e.preventDefault()
        if (error) return
        createObject(sheet, factoryName, name)
        onClose()
      }}
    >
      <div className={styles.newObject}>
        <TextInput
          ref={inputRef}
          aria-label="Name"
          value={name}
          error={error !== undefined}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.target.select()}
          autoComplete="off"
          spellCheck={false}
        />
        {error && (
          <span className={styles.newObjectError} role="alert">
            {error}
          </span>
        )}
      </div>
      <PopoverFoot>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={!!error}>
          Create
        </Button>
      </PopoverFoot>
    </form>
  )
}

/**
 * The name prompt for a new object, and the menu items that open it: one per
 * factory in `factoryNames`. `anchor` is what the prompt points at.
 */
export function useNewObject(
  sheet: Sheet,
  factoryNames: readonly string[],
  anchor: React.RefObject<HTMLElement | null>,
): {
  prompt: React.ReactNode
  menuItems: IContextMenuItem[]
  isOpen: boolean
} {
  const [factoryName, setFactoryName] = useState<string | undefined>()
  const inputRef = useRef<HTMLInputElement>(null)
  const close = () => setFactoryName(undefined)

  const menuItems = useMemo(
    () =>
      factoryNames.map((name): IContextMenuItem => ({
        type: 'normal',
        label: `New ${name}…`,
        callback: () => setFactoryName(name),
      })),
    [factoryNames],
  )

  const prompt = (
    <Popover
      open={factoryName !== undefined}
      onOpenChange={(open) => {
        if (!open) close()
      }}
      anchor={anchor}
      initialFocus={inputRef}
      side="bottom"
      align="start"
      width={240}
      title={factoryName && `New ${factoryName}`}
      bare
    >
      {factoryName !== undefined && (
        <NewObjectForm
          sheet={sheet}
          factoryName={factoryName}
          inputRef={inputRef}
          onClose={close}
        />
      )}
    </Popover>
  )
  return {prompt, menuItems, isOpen: factoryName !== undefined}
}

/** The plus beside a sheet: a menu of what its factories can make. */
export const NewObjectButton: React.FC<{
  menuItems: IContextMenuItem[]
  isOpen: boolean
  ref: React.Ref<HTMLButtonElement>
}> = ({menuItems, isOpen, ref}) => (
  // The menu's clicks bubble here through React, and would select the sheet.
  <span onClick={(e) => e.stopPropagation()}>
    <Menu
      tooltip="New object"
      align="end"
      trigger={
        <IconButton
          ref={ref}
          label="New object"
          size="sm"
          className={styles.add}
          selected={isOpen ? true : undefined}
          data-testid="OutlinePanel-NewObject"
        >
          <Plus />
        </IconButton>
      }
    >
      <MenuHeader>New object</MenuHeader>
      {menuItems.map((item) => (
        <MenuItem key={item.label as string} onClick={item.callback}>
          {item.label as string}
        </MenuItem>
      ))}
    </Menu>
  </span>
)

export const useFactoryNames = (sheet: Sheet): readonly string[] =>
  useVal(sheet.factories.statusP.names)
