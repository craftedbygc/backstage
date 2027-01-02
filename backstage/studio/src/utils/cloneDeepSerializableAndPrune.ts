import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'
import {
  gradientToJson,
  isGradientValue,
} from '@unseenco/backstage-shared/gradients/gradient'
import {isPlainObject} from 'lodash-es'

/**
 * Deep-clones a plain JS object or a `string | number | boolean`. In case of a plain
 * object, all its sub-props that aren't `string | number | boolean` or arrays get pruned. Also,
 * all empty objects (i.e. `{}`) get pruned.
 *
 * It follows the global rule that values pointed to by `object.props[...]` are
 * never `null | undefined` or an empty object.
 */
export function cloneDeepSerializableAndPrune<T>(v: T): T | undefined {
  if (
    typeof v === 'boolean' ||
    typeof v === 'string' ||
    typeof v === 'number'
  ) {
    return v
  } else if (Array.isArray(v)) {
    // Only gradients, and custom types, which check what is in them
    return isGradientValue(v) ? (gradientToJson(v) as $IntentionalAny) : v
  } else if (isPlainObject(v)) {
    const cloned: $IntentionalAny = {}
    let clonedAtLeastOneProp = false
    for (const [key, val] of Object.entries(v as {})) {
      const clonedVal = cloneDeepSerializableAndPrune(val)
      if (clonedVal !== undefined) {
        cloned[key] = val
        clonedAtLeastOneProp = true
      }
    }
    if (clonedAtLeastOneProp) {
      return cloned
    }
  } else {
    return undefined
  }
}
