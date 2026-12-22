import React from 'react'
import {Tooltip as BaseTooltip} from '@base-ui/react/tooltip'
import {useStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {Kbd} from '@unseenco/backstage/studio/primitives/Kbd/Kbd'
import styles from './Tooltip.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {useSetting} from '@unseenco/backstage/studio/settings/settings'

type Side = 'top' | 'bottom' | 'left' | 'right'
type Align = 'start' | 'center' | 'end'

/** How long the pointer rests on a trigger before its tooltip opens. */
const tooltipDelay = 400

export type TooltipProps = {
  /** What the tooltip says. Plain text, or a `TooltipContent` for a title and description. */
  content: React.ReactNode
  /** A keyboard shortcut shown after the text, e.g. `⌘S`. */
  shortcut?: string
  /**
   * The trigger: one element that takes a ref and spreads props onto a DOM
   * element (Studio's buttons do, as do Base UI parts like `Menu.Trigger`).
   */
  children: React.ReactElement
  side?: Side
  align?: Align
  /** Gap between the trigger and the tooltip. */
  sideOffset?: number
  /** Let long text wrap at the tooltip's max width instead of one line. */
  wrap?: boolean
  /** Don't show the tooltip; the trigger still renders. */
  disabled?: boolean
  /** Controlled open state, e.g. to show a tooltip pinned in the gallery. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Overrides the group delay for this trigger. */
  delay?: number
  className?: string
}

/**
 * Studio's tooltip (tray.css `.tip`), on Base UI. Tooltips share one delay
 * group (see `TooltipProvider`), so moving from one trigger to the next
 * shows the next tooltip at once.
 *
 * ```tsx
 * <Tooltip content="Save version" shortcut="⌘S">
 *   <IconButton label="Save version"><SaveIcon /></IconButton>
 * </Tooltip>
 * ```
 *
 * Native `title=` is only for text that can't take a tooltip, such as
 * truncated values that repeat their full text.
 */
export function Tooltip({
  content,
  shortcut,
  children,
  side = 'bottom',
  align = 'center',
  sideOffset = 6,
  wrap,
  disabled,
  open,
  onOpenChange,
  delay,
  className,
}: TooltipProps) {
  const container = useStudioPortalContainer()
  const tooltipsOn = useSetting('tooltips')
  return (
    <BaseTooltip.Root
      open={open}
      onOpenChange={onOpenChange ? (o) => onOpenChange(o) : undefined}
      disabled={disabled || !tooltipsOn}
    >
      <BaseTooltip.Trigger render={children} delay={delay} />
      <BaseTooltip.Portal container={container}>
        <BaseTooltip.Positioner
          className={styles.positioner}
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={8}
        >
          <BaseTooltip.Popup
            className={cx(styles.tip, className)}
            data-wrap={wrap ? '' : undefined}
          >
            {content}
            {shortcut && <Kbd>{shortcut}</Kbd>}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  )
}

/** A title line with a muted description under it, for richer tooltips. */
export const TooltipContent: React.FC<{
  title: React.ReactNode
  children?: React.ReactNode
}> = ({title, children}) => (
  <span className={styles.stack}>
    <span className={styles.title}>{title}</span>
    {children && <span className={styles.description}>{children}</span>}
  </span>
)

/**
 * The shared delay group for every Studio tooltip. Mounted once per Studio
 * shadow root (see `css.tsx`); tooltips outside it still work, with Base UI's
 * own delay.
 */
export const TooltipProvider: React.FC<{children: React.ReactNode}> = ({
  children,
}) => (
  <BaseTooltip.Provider delay={tooltipDelay} closeDelay={0}>
    {children}
  </BaseTooltip.Provider>
)
