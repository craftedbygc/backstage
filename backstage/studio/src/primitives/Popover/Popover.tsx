import React from 'react'
import {Popover as BasePopover} from '@base-ui/react/popover'
import {useStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import styles from './Popover.module.css'
import {cx} from '@unseenco/backstage/studio/primitives/utils'

type Side = 'top' | 'bottom' | 'left' | 'right'
type Align = 'start' | 'center' | 'end'

/**
 * The surface's class names: for popovers that aren't Base UI popovers yet,
 * and for `Dialog`, which shares the surface.
 */
export const popoverClassNames = {
  surface: styles.surface,
  head: styles.head,
  title: styles.title,
  body: styles.body,
  foot: styles.foot,
  backdrop: styles.backdrop,
  dialog: styles.dialog,
  dialogBody: styles.dialogBody,
} as const

export const CloseIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
)

export type PopoverProps = {
  /**
   * The element that opens the popover; takes a ref and spreads props. Leave
   * it out for a popover opened by other code (`open`), positioned at
   * `anchor`.
   */
  trigger?: React.ReactElement
  /** A tooltip on the trigger (wrapping the trigger in `Tooltip` won't work). */
  tooltip?: React.ReactNode
  /** Don't show the tooltip for now; the trigger isn't remounted. */
  tooltipDisabled?: boolean
  /**
   * The button that opens a popover without a trigger. The popover points at it
   * and returns focus to it. Its `onClick` should toggle `open`: pressing it
   * doesn't count as an outside press.
   */
  opener?: React.RefObject<HTMLElement | null>
  /** What a popover without a trigger or opener points at. */
  anchor?: React.RefObject<Element | null>
  /** Where focus goes when it closes; the trigger or opener by default. */
  finalFocus?: React.RefObject<HTMLElement | null>
  /** A heading at the top; also the popover's accessible name. */
  title?: React.ReactNode
  /** The accessible name of a popover without a `title`. */
  'aria-label'?: string
  /** Show a close button in the head. */
  closeButton?: boolean
  /** Buttons along the bottom edge, right-aligned. */
  footer?: React.ReactNode
  children?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultOpen?: boolean
  side?: Side
  align?: Align
  sideOffset?: number
  /** Show an arrow pointing at the trigger. */
  arrow?: boolean
  /** Popup width in px. */
  width?: number
  /** Where focus goes when it opens, e.g. a ref to its first field. */
  initialFocus?: React.RefObject<HTMLElement | null>
  /** Don't wrap children in the padded body (for custom layouts). */
  bare?: boolean
  className?: string
}

/**
 * A popover (tray.css `.pop`) on Base UI: anchored to its trigger, closes on
 * Escape and outside presses, returns focus to the trigger.
 *
 * ```tsx
 * <Popover
 *   trigger={<Button>Clear state</Button>}
 *   title="Clear state?"
 *   footer={<><Button variant="quiet">Cancel</Button><Button variant="danger">Clear</Button></>}
 * >
 *   <p>This can't be undone.</p>
 * </Popover>
 * ```
 */
export function Popover({
  trigger,
  tooltip,
  tooltipDisabled,
  opener,
  anchor = opener,
  finalFocus = opener,
  title,
  'aria-label': ariaLabel,
  closeButton,
  footer,
  children,
  open,
  onOpenChange,
  defaultOpen,
  side = 'bottom',
  align = 'center',
  sideOffset = 8,
  arrow,
  width,
  initialFocus,
  bare,
  className,
}: PopoverProps) {
  const container = useStudioPortalContainer()
  return (
    <BasePopover.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={(next, details) => {
        // Otherwise this closes the popover just before the opener's own click
        // handler runs, which then opens it again.
        if (
          details.reason === 'outside-press' &&
          opener?.current &&
          details.event.composedPath().includes(opener.current)
        ) {
          details.cancel()
          return
        }
        onOpenChange?.(next)
      }}
    >
      {trigger &&
        (tooltip ? (
          <Tooltip content={tooltip} disabled={tooltipDisabled || open}>
            <BasePopover.Trigger render={trigger} />
          </Tooltip>
        ) : (
          <BasePopover.Trigger render={trigger} />
        ))}
      <BasePopover.Portal container={container}>
        <BasePopover.Positioner
          className={styles.positioner}
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={8}
          anchor={anchor}
        >
          <BasePopover.Popup
            className={cx(styles.surface, className)}
            style={width ? {width} : undefined}
            aria-label={ariaLabel}
            initialFocus={initialFocus}
            finalFocus={finalFocus}
          >
            {arrow && <BasePopover.Arrow className={styles.arrow} />}
            {(title || closeButton) && (
              <div
                className={styles.head}
                data-has-close={closeButton ? '' : undefined}
              >
                <BasePopover.Title className={styles.title}>
                  {title}
                </BasePopover.Title>
                {closeButton && (
                  <BasePopover.Close
                    render={
                      <IconButton label="Close" size="sm">
                        <CloseIcon />
                      </IconButton>
                    }
                  />
                )}
              </div>
            )}
            {bare ? children : <div className={styles.body}>{children}</div>}
            {footer && <div className={styles.foot}>{footer}</div>}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}

/**
 * The popover surface on its own, for popovers positioned by other code
 * (`usePopover`). Same look and entry motion as `Popover`.
 */
export function PopoverSurface({
  className,
  ref,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  ref?: React.Ref<HTMLDivElement>
}) {
  return <div ref={ref} {...props} className={cx(styles.surface, className)} />
}

/** A popover's heading row, for `PopoverSurface`. */
export const PopoverHead: React.FC<{
  children: React.ReactNode
  /** e.g. a close button */
  aside?: React.ReactNode
}> = ({children, aside}) => (
  <div className={styles.head} data-has-close={aside ? '' : undefined}>
    <h2 className={styles.title}>{children}</h2>
    {aside}
  </div>
)

/** A popover's padded body, for `PopoverSurface`. */
export const PopoverBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div {...props} className={cx(styles.body, className)} />

/** A popover's footer with right-aligned buttons, for `PopoverSurface`. */
export const PopoverFoot: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div {...props} className={cx(styles.foot, className)} />
