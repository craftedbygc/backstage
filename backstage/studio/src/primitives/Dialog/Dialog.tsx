import React from 'react'
import {Dialog as BaseDialog} from '@base-ui/react/dialog'
import {AlertDialog as BaseAlertDialog} from '@base-ui/react/alert-dialog'
import {useStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {
  CloseIcon,
  popoverClassNames as styles,
} from '@unseenco/backstage/studio/primitives/Popover/Popover'
import {cx} from '@unseenco/backstage/studio/primitives/utils'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'

export type DialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /**
   * The heading; also the dialog's accessible name. With `bare`, label the
   * dialog with `aria-labelledby` instead.
   */
  title?: React.ReactNode
  /** Text under the heading; also the dialog's accessible description. */
  description?: React.ReactNode
  /** Show a close button in the head. */
  closeButton?: boolean
  /** Buttons along the bottom edge, right-aligned. */
  footer?: React.ReactNode
  children?: React.ReactNode
  /** Width in px or a CSS length (318px by default, tray.css `.dlg`). */
  width?: number | string
  /** Height as a CSS length; by default it fits its content. */
  height?: string
  /**
   * Render only `children` on the surface, without the head, body and
   * footer, for dialogs with their own layout (the merge dialog).
   */
  bare?: boolean
  /** Where focus goes when it opens, e.g. the safe choice. */
  initialFocus?: React.RefObject<HTMLElement | null>
  /**
   * `false` leaves the rest of the page usable: no backdrop, and only Escape
   * and its own buttons close it.
   */
  modal?: boolean
  /** Keep it open when the backdrop is pressed (Escape still closes it). */
  disablePointerDismissal?: boolean
  className?: string
  'data-testid'?: string
  /** For `bare` dialogs: the id of their own heading. */
  'aria-labelledby'?: string
}

type Parts = typeof BaseDialog | typeof BaseAlertDialog

/**
 * A modal owns the keyboard and pointer: keys typed in it don't reach
 * Studio's shortcuts (window listeners), and presses and wheel turns on it or
 * its backdrop don't reach the host page. Base UI's own Escape and
 * outside-press handling listen in the capture phase, so they still work.
 */
const keepEventsInside = {
  onKeyDown: (e: React.SyntheticEvent) => e.stopPropagation(),
  onKeyUp: (e: React.SyntheticEvent) => e.stopPropagation(),
  onPointerDown: (e: React.SyntheticEvent) => e.stopPropagation(),
  onWheel: (e: React.SyntheticEvent) => e.stopPropagation(),
}

function DialogShell({
  Parts,
  open,
  onOpenChange,
  title,
  description,
  closeButton,
  footer,
  children,
  width,
  height,
  bare,
  initialFocus,
  modal = true,
  disablePointerDismissal = modal ? undefined : true,
  className,
  ...rest
}: DialogProps & {Parts: Parts}) {
  const container = useStudioPortalContainer()
  const Root = Parts.Root as typeof BaseDialog.Root
  return (
    <Root
      open={open}
      onOpenChange={(o) => onOpenChange(o)}
      modal={modal}
      // AlertDialog never dismisses on the backdrop; don't pass undefined over that.
      {...(disablePointerDismissal === undefined
        ? {}
        : {disablePointerDismissal})}
    >
      <Parts.Portal container={container}>
        {modal && (
          <Parts.Backdrop className={styles.backdrop} {...keepEventsInside} />
        )}
        <Parts.Popup
          className={cx(styles.surface, styles.dialog, className)}
          style={
            {
              '--dialog-width':
                typeof width === 'number' ? `${width}px` : width,
              height,
            } as React.CSSProperties
          }
          initialFocus={initialFocus}
          {...keepEventsInside}
          {...rest}
        >
          {bare ? (
            children
          ) : (
            <>
              <div
                className={styles.head}
                data-has-close={closeButton ? '' : undefined}
              >
                <Parts.Title className={styles.title}>{title}</Parts.Title>
                {closeButton && (
                  <Parts.Close
                    render={
                      <IconButton label="Close" size="sm">
                        <CloseIcon />
                      </IconButton>
                    }
                  />
                )}
              </div>
              {(description || children) && (
                <ScrollArea
                  viewportClassName={cx(styles.body, styles.dialogBody)}
                >
                  {description && (
                    <Parts.Description render={<p />}>
                      {description}
                    </Parts.Description>
                  )}
                  {children}
                </ScrollArea>
              )}
              {footer && <div className={styles.foot}>{footer}</div>}
            </>
          )}
        </Parts.Popup>
      </Parts.Portal>
    </Root>
  )
}

/**
 * A modal dialog (tray.css `.pop` + `.dlg`) on Base UI: centred on a dimmed
 * backdrop, traps focus, closes on Escape and backdrop presses, returns focus.
 *
 * ```tsx
 * <Dialog open={open} onOpenChange={setOpen} title="Access key" footer={…}>
 *   <TextInput … />
 * </Dialog>
 * ```
 */
export function Dialog(props: DialogProps) {
  return <DialogShell Parts={BaseDialog} {...props} />
}

/**
 * A dialog that needs an answer (`role="alertdialog"`): pressing the backdrop
 * doesn't close it. Use for confirmations and conflicts.
 */
export function AlertDialog(
  props: Omit<DialogProps, 'disablePointerDismissal' | 'modal'>,
) {
  return <DialogShell Parts={BaseAlertDialog} {...props} />
}

/** Closes the enclosing `Dialog` or `AlertDialog` when pressed; render your own button. */
export const DialogClose: React.FC<{children: React.ReactElement}> = ({
  children,
}) => <BaseDialog.Close render={children} />
