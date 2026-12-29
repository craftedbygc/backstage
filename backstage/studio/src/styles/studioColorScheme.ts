import {useSyncExternalStore} from 'react'
import type {StudioColorScheme, StudioColorSchemeSetting} from './tokens'

/**
 * Which colour scheme Studio shows, for the few things CSS can't recolour,
 * such as a canvas. Everything else uses the `--studio-*` tokens, which the
 * token sheet switches by itself.
 */
let setting: StudioColorSchemeSetting = 'system'
const listeners = new Set<() => void>()

/** Only for the token sheet's `setStudioColorScheme`. */
export function storeColorSchemeSetting(next: StudioColorSchemeSetting): void {
  setting = next
  listeners.forEach((listener) => listener())
}

const systemPrefersLight = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: light)')
    : undefined

export function getStudioColorScheme(): StudioColorScheme {
  if (setting !== 'system') return setting
  return systemPrefersLight()?.matches ? 'light' : 'dark'
}

export function onStudioColorSchemeChange(listener: () => void): () => void {
  const query = systemPrefersLight()
  listeners.add(listener)
  query?.addEventListener('change', listener)
  return () => {
    listeners.delete(listener)
    query?.removeEventListener('change', listener)
  }
}

export function useStudioColorScheme(): StudioColorScheme {
  return useSyncExternalStore(
    onStudioColorSchemeChange,
    getStudioColorScheme,
    () => 'dark',
  )
}
