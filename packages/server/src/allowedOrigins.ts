/**
 * A site's `allowedOrigins`: exact origins, plus two wildcard forms.
 *
 * - `http://localhost:*`: any port on the person's own machine.
 * - `https://deploy-preview-*--acme.netlify.app`: a host's deploy previews of
 *   one site. The `*` is in the first label and `--<site name>` follows it.
 *
 * A listed page can start a sign-in and gets the session, so nothing broader is
 * accepted: `*.netlify.app` would let in anyone's site. Patterns are matched
 * against the whole origin, never as a text prefix.
 */
const LOCALHOST = 'http://localhost:*'

const PREVIEWS =
  /^https:\/\/((?:[a-z0-9]+-+)*)\*(--[a-z0-9]+(?:-+[a-z0-9]+)*(?:\.[a-z0-9]+(?:-+[a-z0-9]+)*){2,})$/

/** What `*` stands for in a preview: no dots, and no `--` of its own. */
const WILDCARD = '[a-z0-9]+(?:-[a-z0-9]+)*'

export function isOriginPattern(value: string): boolean {
  return value === LOCALHOST || PREVIEWS.test(value)
}

/** Whether `value` can be listed: an http(s) origin, or a wildcard form. */
export function isAllowedOriginEntry(value: string): boolean {
  if (isOriginPattern(value)) return true
  if (value.includes('*')) return false
  try {
    const url = new URL(value)
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      url.origin === value
    )
  } catch {
    return false
  }
}

function matches(entry: string, origin: string): boolean {
  if (entry === origin) return true
  if (entry === LOCALHOST) return /^http:\/\/localhost(:\d+)?$/.test(origin)
  const preview = PREVIEWS.exec(entry)
  if (!preview) return false
  const [, before, after] = preview
  return new RegExp(
    `^https://${before}${WILDCARD}${after.replace(/\./g, '\\.')}$`,
  ).test(origin)
}

export function originIsAllowed(
  entries: string[] | undefined,
  origin: string,
): boolean {
  return !!entries?.some((entry) => matches(entry, origin))
}
