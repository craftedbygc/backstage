import React from 'react'
import {Popover as BasePopover} from '@base-ui/react/popover'
import {useStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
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
  /** The element that opens the popover; takes a ref and spreads props. */
  trigger: React.ReactElement
  /** A heading at the top; also the popover's accessible name. */
  title?: React.ReactNode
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
  title,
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
      onOpenChange={onOpenChange ? (o) => onOpenChange(o) : undefined}
    >
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal container={container}>
        <BasePopover.Positioner
          className={styles.positioner}
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={8}
        >
          <BasePopover.Popup
            className={cx(styles.surface, className)}
            style={width ? {width} : undefined}
            initialFocus={initialFocus}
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
export const PopoverSurface = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(function PopoverSurface({className, ...props}, ref) {
  return <div ref={ref} {...props} className={cx(styles.surface, className)} />
})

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
