/**
 * Ready-made controls for visitors of a page: `<bs-panel>`, and one element for
 * each type of prop. They go on top of `controls()` from
 * `@unseenco/backstage/controls`, and need neither Studio nor a framework.
 * Importing this defines the elements.
 *
 * @packageDocumentation
 */

import type {BsColor} from './color'
import type {BsGradient} from './gradient'
import type {BsNumber} from './number'
import type {BsPanel} from './panel'
import {defineElements} from './panel'
import type {BsSelect, BsText, BsToggle} from './simple'

export {createControl} from './panel'
export type {ControlElement, ThemedElement} from './ControlElement'
export type {ControlsTheme, ControlsThemeColors} from './theme'
export type {BsColor, BsGradient, BsNumber, BsPanel, BsSelect, BsText, BsToggle}

declare global {
  interface HTMLElementTagNameMap {
    'bs-panel': BsPanel
    'bs-number': BsNumber
    'bs-color': BsColor
    'bs-gradient': BsGradient
    'bs-toggle': BsToggle
    'bs-select': BsSelect
    'bs-text': BsText
  }
}

defineElements()
