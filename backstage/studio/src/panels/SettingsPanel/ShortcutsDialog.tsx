import React, {useState} from 'react'
import {versionPlaces} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {Button, Dialog, Kbd} from '@unseenco/backstage/studio/primitives'
import {
  formatKeys,
  isShortcutTurnedOff,
  listShortcuts,
} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {isBackstageLiteStudio} from '@unseenco/backstage/studio/utils/backstageLiteMode'
import {isSinglePane} from '@unseenco/backstage/studio/utils/studioLayout'
import styles from './ShortcutsDialog.module.css'
import paneStyles from './SettingsPanel.module.css'

/** The list is read each time the dialog opens. */
const ShortcutList: React.FC = () => (
  <>
    {listShortcuts({
      sequencer: !isBackstageLiteStudio(),
      outline: !isSinglePane(),
      versions: versionPlaces().length > 0,
    }).map((group) => (
      <section key={group.scope} aria-label={group.name}>
        <h3 className={styles.groupName}>{group.name}</h3>
        <dl className={styles.list}>
          {group.shortcuts.map(({id, label, keys}) => {
            const off = isShortcutTurnedOff(id)
            return (
              <div
                key={id}
                className={styles.row}
                data-shortcut={id}
                data-off={off ? '' : undefined}
              >
                <dt>
                  {label}
                  {off && (
                    <span className={styles.off}>Turned off by this site</span>
                  )}
                </dt>
                <dd className={styles.keys}>
                  {keys.map((k, i) => (
                    <React.Fragment key={i}>
                      {i > 0 && <span>or</span>}
                      <Kbd>{formatKeys(k)}</Kbd>
                    </React.Fragment>
                  ))}
                </dd>
              </div>
            )
          })}
        </dl>
      </section>
    ))}
  </>
)

/** The Settings pane's row that opens the list of keyboard shortcuts. */
export const ShortcutsRow: React.FC = () => {
  const [open, setOpen] = useState(false)
  return (
    <div className={paneStyles.row}>
      <span className={paneStyles.text}>Keyboard shortcuts</span>
      <Button
        data-testid="SettingsPanel-ShortcutsButton"
        aria-label="View keyboard shortcuts"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        View
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Keyboard shortcuts"
        closeButton
        width={420}
        data-testid="ShortcutsDialog"
      >
        <ShortcutList />
      </Dialog>
    </div>
  )
}
