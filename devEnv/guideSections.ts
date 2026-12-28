/**
 * The sections of the guide (folders of `docs/guide/`), in reading order. The
 * docs sidebar, `llms.txt` and the shipped `AGENTS.md` all use this list; the
 * pages in a section come from its files (`title` and `order` in their
 * frontmatter).
 */
export const guideSections: ReadonlyArray<{
  dir: string
  title: string
  /** For agents choosing what to read. */
  about: string
}> = [
  {dir: 'start', title: 'Start', about: 'first steps, set-up per stack'},
  {dir: 'studio', title: 'Studio', about: 'using the editor, no code'},
  {dir: 'build', title: 'Build', about: 'the code API by topic'},
  {dir: 'integrations', title: 'Integrations', about: 'other libraries'},
  {dir: 'agents', title: 'Agents', about: 'agents writing code or editing'},
  {dir: 'ship', title: 'Ship', about: 'state files, dev server'},
  {dir: 'extend', title: 'Extend', about: 'scripting and adding to Studio'},
  {dir: 'lite', title: 'Backstage Lite', about: 'the small static runtime'},
  {dir: 'reference', title: 'Reference', about: 'commands, config, options'},
]
