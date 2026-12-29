import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {isLonghandPropType} from './internals'

/**
 * Whether two configs given to `sheet.object()` or `sheet.props()` describe the
 * same props, even if their prop types were made by separate calls. Functions
 * the user wrote (`interpolate`, `nudgeFn`) must be the same function, except in
 * a custom type: its name stands for them.
 */
export function arePropConfigsEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false

  const arePropTypes = isLonghandPropType(a) && isLonghandPropType(b)
  const areCustom = arePropTypes && 'custom' in a && 'custom' in b
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    // Made on every call, from the fields compared here.
    if (arePropTypes && key === 'deserializeAndSanitize') continue
    if (areCustom && key === 'interpolate') continue
    if (
      !arePropConfigsEqual(
        (a as $IntentionalAny)[key],
        (b as $IntentionalAny)[key],
      )
    ) {
      return false
    }
  }
  return true
}
