import type {DefaultTheme} from 'vitepress'
import {readGuidePages} from '../../devEnv/agentDocs'
import {guideSections} from '../../devEnv/guideSections'

/**
 * The guide's sidebar, from its files: a section per folder, and its pages by
 * the `order` in their frontmatter. A new page is one new file.
 */
export function guideSidebar(docsRoot: string): DefaultTheme.SidebarItem[] {
  const pages = readGuidePages(docsRoot)
  return guideSections.map(({dir, title}) => ({
    text: title,
    // VitePress opens the section of the page being read.
    collapsed: dir !== 'start',
    items: pages
      .filter((page) => page.path.startsWith(`guide/${dir}/`))
      .map((page) => ({
        text: page.title.replace(/`/g, ''),
        link: `/${page.path.replace(/(index)?\.md$/, '')}`,
      })),
  }))
}
