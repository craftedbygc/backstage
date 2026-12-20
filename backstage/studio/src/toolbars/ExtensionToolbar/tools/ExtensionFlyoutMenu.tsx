import React, {isValidElement, useRef} from 'react'
import styled from 'styled-components'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import type {
  ToolConfigFlyoutMenu,
  ToolconfigFlyoutMenuItem,
} from '@unseenco/backstage/studio/BackstageStudio'
import ToolbarIconButton from '@unseenco/backstage/studio/uiComponents/toolbar/ToolbarIconButton'
import BaseMenu from '@unseenco/backstage/studio/uiComponents/simpleContextMenu/ContextMenu/BaseMenu'
import usePopover from '@unseenco/backstage/studio/uiComponents/Popover/usePopover'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import FlyoutMenuLabel from './FlyoutMenuLabel'
import UnsavedChangesDot, {
  statusDotTopLeft,
} from '@unseenco/backstage/studio/uiComponents/UnsavedChangesDot'

const FlyoutTriggerButton = styled(ToolbarIconButton)`
  ${pointerEventsAutoInNormalMode};
  && {
    position: relative;
    min-width: var(--studio-ctl);
    width: auto;
    padding: 0 8px;
    font-size: 11px;
  }
`

const FlyoutTriggerUnsavedDot = styled(UnsavedChangesDot)`
  ${statusDotTopLeft}
`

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

const ExtensionFlyoutMenu: React.FC<{
  config: FlyoutMenuConfig
}> = ({config}) => {
  const triggerRef = useRef<null | HTMLElement>(null)

  const popover = usePopover(
    () => {
      const triggerBounds = triggerRef.current!.getBoundingClientRect()
      return {
        debugName: 'ExtensionFlyoutMenu:' + config.label,

        constraints: {
          maxX: triggerBounds.right,
          maxY: 8,
          minX: triggerBounds.left,
          minY: 8,
        },
        verticalGap: 2,
      }
    },
    () => {
      return (
        <BaseMenu
          items={config.items.map(
            (option: ToolconfigFlyoutMenuItem, index: number) => ({
              label: (
                <FlyoutMenuLabel
                  text={option.label}
                  showUnsavedIndicator={option.showUnsavedIndicator}
                />
              ),
              callback: () => {
                // this is a user-defined function, so we need to wrap it in a try/catch
                try {
                  option.onClick?.()
                } catch (e) {
                  console.error(e)
                }
              },
            }),
          )}
          onRequestClose={() => {
            popover.close('clicked')
          }}
        />
      )
    },
  )

  return (
    <>
      {popover.node}
      <FlyoutTriggerButton
        ref={triggerRef as $IntentionalAny}
        data-testid={config['data-testid']}
        title={config.title}
        onClick={(e) => {
          popover.open(e, triggerRef.current!)
        }}
      >
        {config.showUnsavedIndicator ? <FlyoutTriggerUnsavedDot /> : null}
        {renderableLabel(config)}
      </FlyoutTriggerButton>
    </>
  )
}

export default ExtensionFlyoutMenu
