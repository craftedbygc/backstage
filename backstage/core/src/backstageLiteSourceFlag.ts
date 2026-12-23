/**
 * For `studio-lite` loaded from source, where `__BACKSTAGE_LITE__` isn't set.
 *
 * The built package must not set the flag: core reads it too, so a page with
 * full core would stop playing its keyframes as soon as Studio loads, and show
 * static values that are hidden behind those keyframes without Studio.
 */
if (typeof __BACKSTAGE_LITE__ === 'undefined' || !__BACKSTAGE_LITE__) {
  ;(
    globalThis as typeof globalThis & {__BACKSTAGE_FORCE_LITE__?: boolean}
  ).__BACKSTAGE_FORCE_LITE__ = true
}
