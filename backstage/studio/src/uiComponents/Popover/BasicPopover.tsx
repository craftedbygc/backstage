import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {pointerEventsAutoInNormalMode} from '@unseenco/backstage/studio/css'
import React from 'react'
import styled from 'styled-components'
import PopoverArrow from './PopoverArrow'

export const popoverBackgroundColor = `var(--studio-pop, #282b2f)`

// Same surface as the Popover primitive (tray.css `.pop`). Callers can still
// override --popover-bg and the stroke variables.
const Container = styled.div`
  position: absolute;
  --popover-bg: ${popoverBackgroundColor};
  --popover-inner-stroke: var(--studio-pop-line);
  --popover-outer-stroke: var(--studio-pop-line);

  border-radius: var(--studio-r-menu);
  background: var(--popover-bg);
  box-shadow: inset 0 0 0 1px var(--popover-outer-stroke),
    var(--studio-pop-shadow);

  color: var(--studio-text);
  font-family: var(--studio-font);
  font-size: var(--studio-fs);
  line-height: var(--studio-lh);
  padding: 4px 8px;
  margin: 0;
  cursor: default;
  ${pointerEventsAutoInNormalMode};
  z-index: 10000;

  & a {
    color: inherit;
  }
`

const BasicPopover: React.FC<{
  className?: string
  showPopoverEdgeTriangle?: boolean
  children: React.ReactNode
}> = React.forwardRef(
  (
    {
      children,
      className,
      showPopoverEdgeTriangle: showPopoverEdgeTriangle = false,
    },
    ref,
  ) => {
    return (
      <Container className={className} ref={ref as $IntentionalAny}>
        {showPopoverEdgeTriangle ? <PopoverArrow /> : undefined}
        {children}
      </Container>
    )
  },
)

export default BasicPopover
