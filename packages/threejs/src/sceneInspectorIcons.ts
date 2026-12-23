// Icons for the scene inspector tree. Same 16px grid, stroke and caps as the
// Studio outline's icons (`outlineIcons.tsx`), so the two trees read alike.

const svg = (body: string, size = 14, strokeWidth = 1.4): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

/** The outline's twist: points down, rotated -90° by CSS when collapsed. */
export const twistIcon = svg('<path d="m4 6 4 4 4-4"/>', 12, 1.7)

/** The magnifier in Studio's `SearchInput`. */
export const searchIcon = svg(
  '<circle cx="7" cy="7" r="4.75"/><path d="m10.5 10.5 3.25 3.25"/>',
  13,
  1.6,
)

const ICONS = {
  scene: svg(
    '<circle cx="8" cy="8" r="5.5"/><path d="M2.5 8h11"/><path d="M8 2.5c2 1.7 2 9.3 0 11"/><path d="M8 2.5c-2 1.7-2 9.3 0 11"/>',
  ),
  group: svg(
    '<path d="M8 2.5 14 5.5 8 8.5 2 5.5 8 2.5Z"/><path d="M2 9l6 3 6-3"/>',
  ),
  mesh: svg(
    '<path d="M8 2 13.5 5v6L8 14 2.5 11V5L8 2Z"/><path d="M2.5 5 8 8l5.5-3"/><path d="M8 8v6"/>',
  ),
  instanced: svg(
    '<path d="M6.5 2.5 11 4.8v4.4L6.5 11.5 2 9.2V4.8l4.5-2.3Z"/><path d="M2 4.8l4.5 2.3L11 4.8"/><path d="M6.5 7.1v4.4"/><path d="M13.5 7v3.7L9.5 13"/>',
  ),
  bone: svg(
    '<circle cx="3.8" cy="12.2" r="1.7"/><circle cx="12.2" cy="3.8" r="1.7"/><path d="m5 11 6-6"/>',
  ),
  camera: svg(
    '<rect x="1.8" y="4.5" width="8.2" height="7" rx="1.2"/><path d="m10 7.2 4.2-2v5.6l-4.2-2"/>',
  ),
  light: svg(
    '<circle cx="8" cy="8" r="2.6"/><path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1"/>',
  ),
  line: svg('<path d="M2 12 6 6l3 4 5-7"/>'),
  points: svg(
    '<circle cx="4" cy="4.5" r=".6"/><circle cx="11.5" cy="4" r=".6"/><circle cx="8" cy="8" r=".6"/><circle cx="4.5" cy="11.5" r=".6"/><circle cx="12" cy="11" r=".6"/>',
    14,
    1.8,
  ),
  sprite: svg(
    '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><circle cx="6" cy="6" r="1"/><path d="m3 12 3.5-3.5L9 11l2-2 2.5 2.5"/>',
  ),
  object: svg('<path d="M8 2.5v11M2.5 8h11"/><circle cx="8" cy="8" r="1.6"/>'),
} as const

export type ObjectIconKind = keyof typeof ICONS

type Flagged = {[flag: string]: unknown}

/** Which icon an object gets, from its `is*` flags. */
export function objectIconKind(object: unknown): ObjectIconKind {
  const o = object as Flagged
  if (o.isScene === true) return 'scene'
  if (o.isInstancedMesh === true || o.isBatchedMesh === true) return 'instanced'
  if (o.isMesh === true || o.isSkinnedMesh === true) return 'mesh'
  if (o.isBone === true) return 'bone'
  if (o.isCamera === true) return 'camera'
  if (o.isLight === true) return 'light'
  if (o.isLine === true) return 'line'
  if (o.isPoints === true) return 'points'
  if (o.isSprite === true) return 'sprite'
  if (o.isGroup === true || o.isLOD === true) return 'group'
  return 'object'
}

export const objectIconSvg = (kind: ObjectIconKind): string => ICONS[kind]
