import React, {Activity, useState} from 'react'
import {useVal} from '@unseenco/backstage/react'
import DetailPanel from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import VersionsPanel from '@unseenco/backstage/studio/panels/VersionsPanel/VersionsPanel'
import SettingsPanel from '@unseenco/backstage/studio/panels/SettingsPanel/SettingsPanel'
import {settingsPaneOpen} from '@unseenco/backstage/studio/settings/settingsStore'

/**
 * Details and Versions share the right area. Both stay mounted under
 * `<Activity>` once shown, so switching keeps each one's scroll, collapsed
 * groups and fields. Versions mounts the first time it opens, and only while
 * remote versions are configured. Settings covers whichever of the two is
 * open, and closing it brings that one back.
 */
const RightPanes: React.FC<{versionsOpen: boolean; remoteOn: boolean}> = ({
  versionsOpen,
  remoteOn,
}) => {
  const [versionsMounted, setVersionsMounted] = useState(versionsOpen)
  if (versionsOpen && !versionsMounted) setVersionsMounted(true)
  const settingsOpen = useVal(settingsPaneOpen.pointer)

  return (
    <>
      <Activity mode={versionsOpen || settingsOpen ? 'hidden' : 'visible'}>
        <DetailPanel />
      </Activity>
      {versionsMounted && remoteOn && (
        <Activity mode={versionsOpen && !settingsOpen ? 'visible' : 'hidden'}>
          <VersionsPanel />
        </Activity>
      )}
      {settingsOpen && <SettingsPanel />}
    </>
  )
}

export default RightPanes
