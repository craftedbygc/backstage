import React from 'react'
import {IconButton} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import type {IconButtonProps} from '@unseenco/backstage/studio/primitives/IconButton/IconButton'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'

export type ToolbarIconButtonProps = Omit<IconButtonProps, 'label'> & {
  /** The tooltip, and the accessible name unless `aria-label` is given. */
  title?: string
  'aria-label'?: string
  /** Markup for the icon (extension tools provide an SVG source string). */
  dangerouslySetInnerHTML?: {__html: string}
}

/**
 * The toolbar's icon button: Studio's `IconButton` with a `title` that shows
 * as a tooltip. Legacy callers mark an on button with the `selected` class;
 * `selected` is the same thing as a prop.
 */
const ToolbarIconButton = React.forwardRef<
  HTMLButtonElement,
  ToolbarIconButtonProps
>(function ToolbarIconButton(
  {
    title,
    'aria-label': ariaLabel,
    className,
    selected,
    dangerouslySetInnerHTML,
    children,
    ...props
  },
  ref,
) {
  const classes = className ? className.split(/\s+/) : []
  const hasSelectedClass = classes.includes('selected')
  const button = (
    <IconButton
      ref={ref}
      // `label` is the accessible name; without a title or aria-label the
      // button's own content names it.
      label={(ariaLabel ?? title) as string}
      className={classes.filter((c) => c !== 'selected').join(' ') || undefined}
      selected={selected ?? (hasSelectedClass ? true : undefined)}
      {...props}
    >
      {dangerouslySetInnerHTML ? (
        <span
          style={{display: 'contents'}}
          dangerouslySetInnerHTML={dangerouslySetInnerHTML}
        />
      ) : (
        children
      )}
    </IconButton>
  )

  return title ? <Tooltip content={title}>{button}</Tooltip> : button
})

export default ToolbarIconButton
