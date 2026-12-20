import {useVal} from '@unseenco/backstage/react'
import {Atom} from '@unseenco/backstage/dataverse'
import getStudio from '@unseenco/backstage/studio/getStudio'
import React, {useEffect, useState} from 'react'
import {Kbd} from '@unseenco/backstage/studio/primitives/Kbd/Kbd'
import {isMac} from '@unseenco/backstage/studio/utils/isMac'
import styles from './StudioHiddenHint.module.css'

/** How long the hint stays up after Studio is hidden. */
export const HIDDEN_HINT_MS = 2600

/** The shortcut that shows Studio again, as this platform writes it. */
export const visibilityShortcutLabel = () => (isMac ? '⌥\\' : 'Alt+\\')

/** When the toolbar's close button last hid Studio (0: never). */
const hiddenByCloseAt = new Atom(0)

/** Hides Studio (as the Alt+Backslash shortcut does) and says how to bring it back. */
export function closeStudio() {
  hiddenByCloseAt.set(Date.now())
  getStudio().transaction(({stateEditors}) => {
    stateEditors.studio.ahistoric.setVisibilityState('everythingIsHidden')
  })
}

/**
 * Top right, for a few seconds after the close button hid Studio: the
 * shortcut that brings it back. Mounted only while Studio is hidden.
 */
const StudioHiddenHint: React.FC = () => {
  const at = useVal(hiddenByCloseAt.pointer)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const left = at + HIDDEN_HINT_MS - Date.now()
    if (at === 0 || left <= 0) return
    setShown(true)
    const timer = setTimeout(() => setShown(false), left)
    return () => clearTimeout(timer)
  }, [at])

  return (
    <div role="status" aria-live="polite" className={styles.region}>
      {shown && (
        <div className={styles.hint} data-testid="StudioHiddenHint">
          Studio hidden. Press <Kbd>{visibilityShortcutLabel()}</Kbd> to bring
          it back.
        </div>
      )}
    </div>
  )
}

export default StudioHiddenHint
