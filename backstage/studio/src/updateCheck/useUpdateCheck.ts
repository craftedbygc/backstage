import {useEffect} from 'react'
import {useVal} from '@unseenco/backstage/react'
import {
  canPublish,
  devServerStatus,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import {useSetting} from '@unseenco/backstage/studio/settings/settings'
import {isDetailsOnly} from '@unseenco/backstage/studio/utils/studioLayout'
import {startUpdateCheck} from './updateCheck'

/**
 * Only where someone is developing (the same test as for Publish): a reviewer
 * on a hosted page can't update the package.
 */
export function useUpdateCheck(): void {
  const developing =
    canPublish(useVal(devServerStatus.pointer)) && !isDetailsOnly()
  const enabled = useSetting('updateNotifications')
  useEffect(() => {
    const current = process.env.BACKSTAGE_VERSION
    if (!developing || !enabled || !current) return
    return startUpdateCheck(current)
  }, [developing, enabled])
}
