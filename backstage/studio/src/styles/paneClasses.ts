/**
 * What extension panes may use to look like Studio: a list of supported
 * tokens, and `bs-*` classes for the common controls.
 *
 * Both are public (`docs/guide/manual/authoring-extensions.md`), so don't
 * rename or remove anything here without a changelog entry.
 *
 * The control classes aren't written out: they are Studio's own primitives'
 * CSS with the class names swapped, so a pane's buttons can't drift from
 * Studio's. Plain CSS rather than components, because Studio bundles its own
 * React and a pane may be written with anything.
 */
import buttonStyles from '@unseenco/backstage/studio/primitives/Button/Button.module.css'
import iconButtonStyles from '@unseenco/backstage/studio/primitives/IconButton/IconButton.module.css'
import fieldStyles from '@unseenco/backstage/studio/primitives/Field/Field.module.css'
import segmentedStyles from '@unseenco/backstage/studio/primitives/SegmentedControl/SegmentedControl.module.css'
import {getStudioStyles, registerStudioStyles} from './styleRegistry'

/** The `--studio-*` tokens extensions can rely on. The others may change. */
export const publicStudioTokens = [
  // surfaces
  'panel',
  'field',
  'chip',
  'hover',
  'press',
  // text, strongest first
  'text',
  'text-2',
  'text-3',
  'text-4',
  // lines
  'line',
  'line-soft',
  'line-strong',
  // accent (selection)
  'accent',
  'accent-ink',
  'accent-text',
  'accent-soft',
  'accent-line',
  // status
  'danger',
  'danger-soft',
  'ok',
  'unsaved',
  // shape and size
  'radius',
  'r-sm',
  'ctl',
  'tree-row',
  // type
  'font',
  'mono',
  'fs',
  'fs-sm',
  'fs-mono',
  'lh',
  // motion
  't-fast',
  'ease',
] as const

type ClassMap = Readonly<Record<string, string>>

/**
 * A primitive's compiled CSS under public class names. `names` maps its local
 * names to public ones; any other becomes `<first public name>-<local>`, so no
 * rule for Studio's own elements is repeated.
 */
export function toPublicCss(
  css: string,
  classMap: ClassMap,
  names: Readonly<Record<string, string>>,
): string {
  const base = Object.values(names)[0]
  let out = css
  for (const [local, compiled] of Object.entries(classMap)) {
    out = out.replace(
      new RegExp(`\\.${compiled}(?![\\w-])`, 'g'),
      `.${names[local] ?? `${base}-${local}`}`,
    )
  }
  // Plain HTML says these with ARIA; the primitives set data attributes.
  return out
    .replace(
      /\[data-(?:selected|pressed)\]/g,
      (attr) => `:is(${attr},[aria-pressed=true],[aria-selected=true])`,
    )
    .replace(/\[aria-disabled=["']?true["']?\]/g, ':is($&,:disabled)')
}

/** Public classes made from a primitive: its local class → the public one. */
export const publicPrimitiveClasses = {
  Button: {button: 'bs-button'},
  IconButton: {button: 'bs-icon-button'},
  // Studio's field is a box around an input. In a pane it's the input itself.
  Field: {field: 'bs-input', area: 'bs-input-area'},
  SegmentedControl: {root: 'bs-segmented', option: 'bs-segmented-option'},
} as const

const primitiveStyles: Record<keyof typeof publicPrimitiveClasses, ClassMap> = {
  Button: buttonStyles,
  IconButton: iconButtonStyles,
  Field: fieldStyles,
  SegmentedControl: segmentedStyles,
}

const ownClasses = `
.bs-input{width:100%;min-width:0;margin:0;border:0;appearance:none}
.bs-input::placeholder{color:var(--studio-text-3)}
.bs-input::-webkit-search-cancel-button{display:none}
select.bs-input{padding-right:24px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='none' stroke='%23999' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m3 4.5 3 3 3-3'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 7px center}
.bs-input>option{background:var(--studio-pop);color:var(--studio-text)}
textarea.bs-input{display:block;height:auto;padding:7px 8px;resize:vertical}
.bs-row{box-sizing:border-box;min-height:var(--studio-tree-row);display:flex;align-items:center;gap:6px;padding:0 8px;border-radius:var(--studio-r-sm);color:var(--studio-text-2);outline:0;transition:background-color var(--studio-t-fast) var(--studio-ease),color var(--studio-t-fast) var(--studio-ease)}
.bs-row:hover{background:var(--studio-hover);color:var(--studio-text)}
.bs-row:active{background:var(--studio-press)}
.bs-row:focus-visible{box-shadow:inset 0 0 0 1px var(--studio-accent-line)}
.bs-row.bs-row:is([data-selected],[aria-selected=true],[aria-current=true]){background:var(--studio-accent-soft);color:var(--studio-accent-text)}
.bs-section{padding:10px 8px 4px;color:var(--studio-text-3);font-size:var(--studio-fs-sm);letter-spacing:.02em}
.bs-scroll{min-height:0;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--studio-line-strong) transparent}
`

/** Registers the `bs-*` classes, for every Studio root. */
export function registerPaneClasses(): void {
  const parts: string[] = []
  for (const [module, names] of Object.entries(publicPrimitiveClasses)) {
    const classMap = primitiveStyles[module as keyof typeof primitiveStyles]
    // `Button_1a2b3c_button` is registered as `Button_1a2b3c`.
    const [local] = Object.keys(names)
    const id = classMap[local].slice(0, -`_${local}`.length)
    const css = getStudioStyles(id)
    if (css) parts.push(toPublicCss(css, classMap, names))
  }
  registerStudioStyles('studio-pane-classes', parts.join('\n') + ownClasses)
}
