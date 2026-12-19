/**
 * Studio's UI primitives (direction C · Tray): Base UI parts styled with CSS
 * modules on the `--studio-*` tokens. Not part of the published API.
 *
 * Every popup portals into the Studio shadow root's portal layer
 * (`useStudioPortalContainer`). States are pseudo-classes plus `data-*`
 * attributes; `data-pin` pins one for the gallery
 * (`packages/playground/src/shared/studio-gallery`).
 */
export {Button} from './Button/Button'
export type {ButtonProps, ButtonVariant} from './Button/Button'
export {IconButton} from './IconButton/IconButton'
export type {IconButtonProps} from './IconButton/IconButton'
export {Kbd} from './Kbd/Kbd'
export {SegmentedControl} from './SegmentedControl/SegmentedControl'
export type {
  SegmentedControlProps,
  SegmentedOption,
} from './SegmentedControl/SegmentedControl'
export {TextInput, TextArea, SearchInput, FieldLabel} from './Field/Field'
export type {
  TextInputProps,
  TextAreaProps,
  SearchInputProps,
  FieldLabelProps,
} from './Field/Field'
export {Chip, Caret} from './Chip/Chip'
export type {ChipProps} from './Chip/Chip'
export type {PinnedState} from './utils'
