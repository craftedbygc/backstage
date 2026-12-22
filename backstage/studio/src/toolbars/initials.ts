/** What an avatar shows: "Ada King Lovelace" → "AL"; for an email, its name part. */
export function initialsOf(name: string): string {
  // Anything but letters and digits is a separator; an email's domain isn't a name.
  const words = name.split('@')[0].match(/[\p{L}\p{M}\p{N}'’]+/gu) ?? []
  const first = words[0]
  if (!first) return '?'
  const last = words.length > 1 ? words[words.length - 1] : ''
  // Spread, not [0]: a letter can be more than one UTF-16 unit.
  return ([...first][0] + ([...last][0] ?? '')).toUpperCase()
}
