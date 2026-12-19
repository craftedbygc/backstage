/**
 * A state the gallery can pin on a primitive with `data-pin`, so every state
 * shows side by side without a pointer. Each primitive's CSS treats
 * `[data-pin='hover']` like `:hover`, and so on.
 */
export type PinnedState = 'hover' | 'active' | 'focus'

/** Joins class names, skipping empty ones. */
export function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ')
}
