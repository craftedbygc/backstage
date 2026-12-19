import React from 'react'
import {ContextOverlay} from './ContextOverlay'
import {createPortal} from 'react-dom'
import {useStudioPortalContainer} from '@unseenco/backstage/studio/uiComponents/studioPortal'

export const ChordialOverlay = () => {
  const portalLayer = useStudioPortalContainer()

  if (!portalLayer) return null

  return createPortal(<ContextOverlay />, portalLayer)
}
