import type {PropTypeConfig} from '@unseenco/backstage/propTypes'
import {
  getPropConfigByPath,
  isPropConfigComposite,
  iteratePropType,
} from '@unseenco/backstage-shared/propTypes/utils'
import type {PathToProp} from '@unseenco/backstage-shared/utils/addresses'
import type {$IntentionalAny} from '@unseenco/backstage-shared/utils/types'

/** One copied simple prop: where it is, what type it is, and its value. */
export interface CopiedValue {
  path: PathToProp
  type: string
  value: unknown
}

/** What must be the same for a value to go from one prop to another. */
const kindOf = (conf: PropTypeConfig): string =>
  conf.type === 'custom' ? `custom:${conf.custom.name}` : conf.type

/**
 * Every simple prop of `config` with the value `getValue` gives for it.
 * Props with no value are left out.
 */
export function collectValues(
  config: PropTypeConfig,
  getValue: (path: PathToProp) => unknown,
): CopiedValue[] {
  const out: CopiedValue[] = []
  for (const {path, conf} of iteratePropType(config, [])) {
    if (isPropConfigComposite(conf)) continue
    const value = getValue(path)
    if (value === undefined || value === null) continue
    out.push({path, type: kindOf(conf), value})
  }
  return out
}

interface PastePlan {
  apply: Array<{path: PathToProp; value: unknown}>
  /** How many copied props the target can't take. */
  skipped: number
}

/**
 * Which copied props a target takes: those whose path exists in its config
 * with the same type, whose value its prop type accepts, and that aren't
 * sequenced (pasting writes static values, never keyframes).
 */
export function planPaste(
  copied: readonly CopiedValue[],
  targetConfig: PropTypeConfig | undefined,
  isSequenced: (path: PathToProp) => boolean = () => false,
): PastePlan {
  const apply: PastePlan['apply'] = []
  let skipped = 0
  for (const {path, type, value} of copied) {
    const conf = getPropConfigByPath(targetConfig, path)
    if (
      !conf ||
      isPropConfigComposite(conf) ||
      kindOf(conf) !== type ||
      isSequenced(path)
    ) {
      skipped++
      continue
    }
    let sanitized: unknown
    try {
      sanitized = (conf as $IntentionalAny).deserializeAndSanitize(value)
    } catch {
      sanitized = undefined
    }
    if (sanitized === undefined) {
      skipped++
      continue
    }
    apply.push({path, value})
  }
  return {apply, skipped}
}
