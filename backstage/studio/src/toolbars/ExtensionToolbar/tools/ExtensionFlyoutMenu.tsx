import React, {isValidElement} from 'react'
import type {
  ToolConfigFlyoutMenu,
  ToolconfigFlyoutMenuItem,
} from '@unseenco/backstage/studio/BackstageStudio'
import {
  Menu,
  MenuItem,
  MenuSeparator,
} from '@unseenco/backstage/studio/primitives/Menu/Menu'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {TooltipContent} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {useIsCollapsed} from '@unseenco/backstage/studio/toolbars/toolbarCollapse'
import styles from './tools.module.css'

/**
 * Extensions pass a string label (`ToolConfigFlyoutMenu`); Studio's own
 * toolbar may also pass an element it made, such as an icon.
 */
export type FlyoutMenuConfig = Omit<ToolConfigFlyoutMenu, 'label'> & {
  label: string | React.ReactElement
}

let didWarnAboutForeignLabel = false

/**
 * Studio bundles its own React, so it can only render strings and its own
 * elements. An element made by the host app's React (another copy, maybe
 * another major), passed by an extension that isn't type-checked, would
 * throw, so it falls back to the title.
 */
export function renderableLabel(config: FlyoutMenuConfig): React.ReactNode {
  const {label} = config
  if (typeof label === 'string' || isValidElement(label)) return label
  if (!didWarnAboutForeignLabel) {
    didWarnAboutForeignLabel = true
    console.warn(
      `Backstage Studio: a toolbar flyout's \`label\` is a React element from another copy of React, which Studio can't render. Pass a string instead.`,
    )
  }
  return config.title ?? '…'
}

const UnsavedDot: React.FC = () => (
  <span className={styles.udot} aria-label="Unsaved changes" role="img" />
)

/** A toolbar button that opens a menu of the extension's items. */
const ExtensionFlyoutMenu: React.FC<{
  config: FlyoutMenuConfig
}> = ({config}) => {
  const label = renderableLabel(config)
  const dot = config.showUnsavedIndicator ? <UnsavedDot /> : null
  // One checked item makes every item reserve the check column so they align.
  const hasChecks = config.items.some((item) => item.checked !== undefined)
  const mayBeCutShort = useIsCollapsed('names') && typeof label === 'string'
  // An icon gets an icon button; text gets a quiet text button.
  const trigger = isValidElement(label) ? (
    <IconButton
      label={config.title ?? 'Menu'}
      className={styles.flyoutTrigger}
      data-testid={config['data-testid']}
    >
      {label}
      {dot}
    </IconButton>
  ) : (
    <Button
      variant="quiet"
      className={styles.flyoutTrigger}
      data-testid={config['data-testid']}
    >
      <span className={styles.flyoutText}>{label}</span>
      {dot}
    </Button>
  )

  return (
    <Menu
      trigger={trigger}
      tooltip={
        mayBeCutShort ? (
          <TooltipContent title={label}>{config.title}</TooltipContent>
        ) : (
          config.title
        )
      }
    >
      {config.items.map((item: ToolconfigFlyoutMenuItem, index: number) => (
        <React.Fragment key={index}>
          {item.separatorBefore && index > 0 && <MenuSeparator />}
          <MenuItem
            checked={item.checked}
            // plain items in a flyout with checks keep the column empty
            icon={
              hasChecks && item.checked === undefined ? (
                <span aria-hidden="true" />
              ) : undefined
            }
            onClick={() => {
              // a user-defined function, so don't let it break the menu
              try {
                item.onClick?.()
              } catch (e) {
                console.error(e)
              }
            }}
          >
            {item.showUnsavedIndicator ? (
              <span className={styles.flyoutLabel}>
                {item.label}
                <UnsavedDot />
              </span>
            ) : (
              item.label
            )}
          </MenuItem>
        </React.Fragment>
      ))}
    </Menu>
  )
}

export default ExtensionFlyoutMenu
