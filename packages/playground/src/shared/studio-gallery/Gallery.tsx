import React, {useCallback, useEffect, useMemo, useState} from 'react'
import type {StudioTokenKnobs} from '@unseenco/backstage/studio/styles/tokens'
import {GalleryShadow} from './GalleryShadow'
import {galleryCss} from './galleryCss'
import {
  diffKnobs,
  diffTokens,
  getDefaultKnobs,
  loadKnobs,
  saveKnobs,
} from './knobState'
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
  const [knobs, setKnobs] = useState<StudioTokenKnobs>(loadKnobs)

  useEffect(() => saveKnobs(knobs), [knobs])

  const onChange = useCallback(
    (key: keyof StudioTokenKnobs, value: string | number) =>
      setKnobs((k) => ({...k, [key]: value})),
    [],
  )
  const onReset = useCallback(() => setKnobs(getDefaultKnobs()), [])

  // Only the variables that differ from the defaults go on the wrapper, so the
  // adopted token sheet stays in charge of everything else.
  const changedVars = useMemo(() => diffTokens(knobs), [knobs])
  const changedKnobs = useMemo(() => diffKnobs(knobs), [knobs])

  return (
    <GalleryShadow tokens={changedVars} css={galleryCss}>
      <TokenPanel
        knobs={knobs}
        onChange={onChange}
        onReset={onReset}
        changedKnobs={changedKnobs}
        changedVars={changedVars}
      />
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
