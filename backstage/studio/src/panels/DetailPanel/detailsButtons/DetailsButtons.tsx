import React, {useContext, useEffect} from 'react'
import {usePrism} from '@unseenco/backstage/react'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import {encodePathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import {Button} from '@unseenco/backstage/studio/primitives/Button/Button'
import {ScrollArea} from '@unseenco/backstage/studio/primitives/ScrollArea/ScrollArea'
import {Tooltip} from '@unseenco/backstage/studio/primitives/Tooltip/Tooltip'
import {IsOwnRowsContext} from '@unseenco/backstage/studio/panels/DetailPanel/shownProps'
import {
  detailsButtonsLayoutD,
  reportLayoutProblems,
  runDetailsButton,
} from './detailsButtonsRegistry'
import type {
  PlacedDetailsButtons,
  ShownDetailsButton,
} from './detailsButtonsRegistry'
import styles from './DetailsButtons.module.css'

const ButtonList: React.FC<{buttons: ShownDetailsButton[]}> = ({buttons}) => (
  <>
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
  </>
)

/**
 * The buttons added with `studio.addDetailsButtons()` that aren't next to a
 * prop, in a bar that stays at the bottom of the Details pane while its props
 * scroll.
 */
const DetailsButtons: React.FC<{
  sheet: Sheet
  /** Missing for the sheet's own Details. */
  object?: SheetObject
}> = ({sheet, object}) => {
  const layout = usePrism(
    () => detailsButtonsLayoutD(sheet, object).getValue(),
    [sheet, object],
  )

  useEffect(() => reportLayoutProblems(layout), [layout])

  if (layout.bottom.length === 0) return null

  return (
    <div className={styles.bar} data-testid="DetailPanel-Buttons">
      <ScrollArea className={styles.area} viewportClassName={styles.buttons}>
        <ButtonList buttons={layout.bottom} />
      </ScrollArea>
    </div>
  )
}

const none: ReadonlyMap<string, PlacedDetailsButtons> = new Map()

/**
 * The rows of buttons that go next to a compound's props, and next to the
 * compound itself if it's the root. Only in the object's own Details: in
 * "Shared props" a button would change one object and the row all of them.
 */
export function usePlacedDetailsButtons(obj: SheetObject, path: PathToProp) {
  const isOwnRow = useContext(IsOwnRowsContext)
  const prefix = encodePathToProp(path)

  const placed = usePrism(() => {
    if (!isOwnRow) return none
    const ofSheet = isSheetPropsObjectKey(obj.address.objectKey)
    const layout = detailsButtonsLayoutD(
      obj.sheet,
      ofSheet ? undefined : obj,
    ).getValue()
    return layout.placed.size > 0 ? layout.placed : none
  }, [obj, isOwnRow])

  return (side: 'before' | 'after', propKeys: string[] | 'root') => {
    if (placed === none) return null
    const buttons = (
      propKeys === 'root'
        ? [prefix]
        : propKeys.map((key) => encodePathToProp([...path, key]))
    ).flatMap((key) => placed.get(key)?.[side] ?? [])
    if (buttons.length === 0) return null
    return (
      <div
        key={`buttons-${side}-${propKeys}`}
        className={styles.placed}
        data-testid="DetailPanel-PlacedButtons"
      >
        <ButtonList buttons={buttons} />
      </div>
    )
  }
}

export default DetailsButtons
