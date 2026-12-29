import React, {useEffect, useLayoutEffect, useMemo, useState} from 'react'
import {setStudioColorScheme} from '@unseenco/backstage/studio/styles/tokens'
import {GalleryShadow} from './GalleryShadow'
import {galleryCss} from './galleryCss'
import {changedTokens, loadState, saveState} from './knobState'
import type {GalleryState} from './knobState'
import {TokenPanel} from './TokenPanel'
import {
  ButtonsSection,
  CheckboxSection,
  ChipsSection,
  DialogSection,
  EasingSection,
  FieldsSection,
  IconButtonsSection,
  KbdSection,
  MenuSection,
  PaneClassesSection,
  PopoverSection,
  MixedSection,
  PropControlsSection,
  ScrollAreaSection,
  SegmentedSection,
  TooltipSection,
} from './Sections'

export const Gallery: React.FC = () => {
  const [state, setState] = useState<GalleryState>(loadState)

  useEffect(() => saveState(state), [state])
  useLayoutEffect(() => setStudioColorScheme(state.scheme), [state.scheme])

  // Only the variables that differ from the defaults go on the wrapper, so the
  // adopted token sheet stays in charge of everything else.
  const changedVars = useMemo(() => changedTokens(state), [state])

  return (
    <GalleryShadow tokens={changedVars} css={galleryCss}>
      <TokenPanel state={state} setState={setState} changedVars={changedVars} />
      <main className="g-specimens">
        <ButtonsSection />
        <IconButtonsSection />
        <SegmentedSection />
        <FieldsSection />
        <ChipsSection />
        <CheckboxSection />
        <KbdSection />
        <TooltipSection />
        <MenuSection />
        <PopoverSection />
        <DialogSection />
        <EasingSection />
        <ScrollAreaSection />
        <PropControlsSection />
        <MixedSection />
        <PaneClassesSection />
      </main>
    </GalleryShadow>
  )
}
