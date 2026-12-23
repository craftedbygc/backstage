import React, {useEffect} from 'react'
import {usePrism} from '@unseenco/backstage/react'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {
  isDetailsButtonRunning,
  reportDetailsButtonError,
  resolveDetailsButtons,
  runDetailsButton,
} from './detailsButtonsRegistry'
import styles from './DetailsButtons.module.css'

/**
 * The buttons added with `studio.addDetailsButtons()`, in a bar that stays at
 * the bottom of the Details pane while its props scroll.
 */
const DetailsButtons: React.FC<{
  sheet: Sheet
  /** Missing for the sheet's own Details. */
  object?: SheetObject
}> = ({sheet, object}) => {
  const {buttons, errors} = usePrism(() => {
    const errors: unknown[] = []
    const buttons = resolveDetailsButtons(sheet, object, (error) =>
      errors.push(error),
    ).map((resolved) => ({
      resolved,
      running: isDetailsButtonRunning(resolved),
    }))
    return {buttons, errors}
  }, [sheet, object])

  useEffect(() => {
    for (const error of errors) {
      reportDetailsButtonError('Some details buttons are missing', error)
    }
  }, [errors])

  if (buttons.length === 0) return null

  return (
    <div className={styles.bar} data-testid="DetailPanel-Buttons">
      <ScrollArea className={styles.area} viewportClassName={styles.buttons}>
        {buttons.map(({resolved, running}) => {
          const {label, title, svgSource, disabled} = resolved.button
          const off = disabled || running
          return (
            <Tooltip key={resolved.id} content={title} disabled={!title} wrap>
              <Button
                className={styles.button}
                // Not `disabled`, which would hide the tooltip.
                aria-disabled={off || undefined}
                aria-busy={running || undefined}
                data-disabled={off ? '' : undefined}
                onClick={() => runDetailsButton(resolved)}
                icon={
                  svgSource ? (
                    <span
                      className={styles.icon}
                      dangerouslySetInnerHTML={{__html: svgSource}}
                    />
                  ) : undefined
                }
              >
                <span className={styles.label}>{label}</span>
              </Button>
            </Tooltip>
          )
        })}
      </ScrollArea>
    </div>
  )
}

export default DetailsButtons
