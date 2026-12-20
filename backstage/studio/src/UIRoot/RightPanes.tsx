import React, {Activity, useState} from 'react'
import DetailPanel from '@unseenco/backstage/studio/panels/DetailPanel/DetailPanel'
import VersionsPanel from '@unseenco/backstage/studio/panels/VersionsPanel/VersionsPanel'

/**
 * Details and Versions share the right area. Both stay mounted under
 * `<Activity>` once shown, so switching keeps each one's scroll, collapsed
 * groups and fields. Versions mounts the first time it opens, and only while
 * remote versions are configured.
 */
const RightPanes: React.FC<{versionsOpen: boolean; remoteOn: boolean}> = ({
  versionsOpen,
  remoteOn,
}) => {
  const [versionsMounted, setVersionsMounted] = useState(versionsOpen)
  if (versionsOpen && !versionsMounted) setVersionsMounted(true)

  return (
    <>
      <Activity mode={versionsOpen ? 'hidden' : 'visible'}>
        <DetailPanel />
      </Activity>
      {versionsMounted && remoteOn && (
        <Activity mode={versionsOpen ? 'visible' : 'hidden'}>
          <VersionsPanel />
        </Activity>
      )}
    </>
  )
}

export default RightPanes
