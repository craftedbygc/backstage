import React, {Activity, useState} from 'react'
import {usePrism, useVal} from '@unseenco/backstage/react'
import DetailPanel from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import SinglePane from '@unseenco/backstage/studio/panels/SinglePane/SinglePane'
import {isSinglePane} from '@unseenco/backstage/studio/utils/studioLayout'
import VersionsPanel from '@unseenco/backstage/studio/panels/VersionsPanel/VersionsPanel'
import SettingsPanel from '@unseenco/backstage/studio/panels/SettingsPanel/SettingsPanel'
import {
  versionPlaces,
  versionsPanelOpen,
} from '@unseenco/backstage/studio/remoteVersions/remoteVersions'
import {settingsPaneOpen} from '@unseenco/backstage/studio/settings/settingsStore'

/**
 * Details and Versions share the right area. Both stay mounted under
 * `<Activity>` once shown, so switching keeps each one's scroll, collapsed
 * groups and fields. Versions mounts the first time it opens, and only while
 * there is somewhere to keep versions. Settings covers whichever of the two is
 * open, and closing it brings that one back. In the single pane layout, the
 * single pane has Details' place.
 */
const RightPanes: React.FC = () => {
  // Both hooks run on every render (no short-circuit).
  const panelOpen = useVal(versionsPanelOpen.pointer)
  const versionsOn = usePrism(() => versionPlaces().length > 0, [])
  const versionsOpen = panelOpen && versionsOn
  const [versionsMounted, setVersionsMounted] = useState(versionsOpen)
  if (versionsOpen && !versionsMounted) setVersionsMounted(true)
  const settingsOpen = useVal(settingsPaneOpen.pointer)

  return (
    <>
      <Activity mode={versionsOpen || settingsOpen ? 'hidden' : 'visible'}>
        {isSinglePane() ? <SinglePane /> : <DetailPanel />}
      </Activity>
      {versionsMounted && versionsOn && (
        <Activity mode={versionsOpen && !settingsOpen ? 'visible' : 'hidden'}>
          <VersionsPanel />
        </Activity>
      )}
      {settingsOpen && <SettingsPanel />}
    </>
  )
}

export default RightPanes
