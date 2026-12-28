import type {MarkdownRenderer} from 'vitepress'

/** Versions aren't released yet (see "Hidden pages" in `docs/README.md`). */
const unreleased =
  /remote versions?\b|versions? server|\*\*Save version|\*\*Edit from this version/i

/** Leaves the changelog's entries about versions out of the site's copy. */
export function hideUnreleasedChanges(md: MarkdownRenderer) {
  md.core.ruler.push('hide-unreleased', (state) => {
    if (state.env.relativePath !== 'changelog.md') return
    const {tokens} = state
    for (let start = tokens.length - 1; start >= 0; start--) {
      const {type, level} = tokens[start]
      if (type !== 'list_item_open') continue
      const end = tokens.findIndex(
        (t, i) =>
          i > start && t.type === 'list_item_close' && t.level === level,
      )
      const item = tokens.slice(start, end + 1)
      // Only an entry itself, not the "New features" around it.
      if (item.some((t) => t.type === 'bullet_list_open')) continue
      if (item.some((t) => unreleased.test(t.content.replace(/\s+/g, ' ')))) {
        tokens.splice(start, item.length)
      }
    }
  })
}
