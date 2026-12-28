import fs from 'node:fs'
import path from 'node:path'
import {defineConfig} from 'vitepress'
import {buildLlmsFiles} from '../../devEnv/agentDocs'
import {studioTokensPlugin} from './studioTokensPlugin'
import {codeTheme} from './theme/codeTheme'
import {hideUnreleasedChanges} from './hideUnreleased'
import {guideSidebar} from './sidebar'

export default defineConfig({
  title: 'Backstage.js',
  description: 'Guides and API reference for Backstage.js',
  /** Production and preview deploys live under /docs/ on the unified Netlify site. */
  base: '/docs/',
  cleanUrls: true,
  /** Studio's design system is dark only. */
  appearance: 'force-dark',
  markdown: {
    theme: codeTheme,
    config(md) {
      // Vue drops a line break between two elements, which joins the words of
      // `**this:**` at the end of a line to a link at the start of the next.
      md.renderer.rules.softbreak = () => ' '
      hideUnreleasedChanges(md)
    },
  },
  vite: {plugins: [studioTokensPlugin()]},
  srcExclude: ['README.md', 'agents/**'],
  /** Pages with `hidden: true` stay out of search, here and elsewhere. */
  transformPageData(pageData) {
    if (!pageData.frontmatter.hidden) return
    pageData.frontmatter.head = [['meta', {name: 'robots', content: 'noindex'}]]
  },
  /** llms.txt (agent index, absolute URLs) and llms-full.txt (every page). */
  buildEnd(siteConfig) {
    const {llms, llmsFull} = buildLlmsFiles(siteConfig.srcDir)
    fs.writeFileSync(path.join(siteConfig.outDir, 'llms.txt'), llms)
    fs.writeFileSync(path.join(siteConfig.outDir, 'llms-full.txt'), llmsFull)
  },
  themeConfig: {
    search: {
      provider: 'local',
      options: {
        _render(src, env, md) {
          const html = md.render(src, env)
          return env.frontmatter?.hidden ? '' : html
        },
        miniSearch: {
          searchOptions: {
            // The guide first: the API has a page for every member.
            boostDocument: (id: string) => (id.includes('/api/') ? 0.4 : 1),
          },
        },
      },
    },
    // Demos and GitHub are beside these, in `theme/Layout.vue`.
    nav: [
      {
        text: 'Guide',
        link: '/guide/start/',
        // Every guide page but those of the two sections with their own tab.
        activeMatch: '^/guide/(?!studio/|agents/)',
      },
      {text: 'Studio', link: '/guide/studio/', activeMatch: '^/guide/studio/'},
      {text: 'Agents', link: '/guide/agents/', activeMatch: '^/guide/agents/'},
      {text: 'API', link: '/api/', activeMatch: '^/api/'},
      {text: 'Changelog', link: '/changelog'},
    ],
    outline: [2, 3],
    sidebar: {
      '/guide/': guideSidebar(path.join(__dirname, '..')),
      '/api/': [
        {
          text: 'API reference',
          items: [
            {text: 'Overview', link: '/api/'},
            {
              text: '@unseenco/backstage',
              link: '/api/backstage-core',
            },
            {
              text: '@unseenco/backstage/studio',
              link: '/api/backstage-studio',
            },
            {
              text: '@unseenco/backstage/threejs',
              link: '/api/backstage-threejs',
            },
            {
              text: '@unseenco/backstage/threejs/extension',
              link: '/api/backstage-threejs-extension',
            },
            {
              text: '@unseenco/backstage/threejs/r3f',
              link: '/api/backstage-threejs-r3f',
            },
            {
              text: '@unseenco/backstage/dataverse',
              link: '/api/backstage-dataverse',
            },
            {
              text: '@unseenco/backstage/gsap',
              link: '/api/backstage-gsap',
            },
            {
              text: '@unseenco/backstage/animejs',
              link: '/api/backstage-animejs',
            },
            {
              text: '@unseenco/backstage/react',
              link: '/api/backstage-react',
            },
            {
              text: '@unseenco/backstage/core-lite',
              link: '/api/backstage-core-lite',
            },
            {
              text: '@unseenco/backstage/dev-server',
              link: '/api/backstage-dev-server',
            },
            {
              text: '@unseenco/backstage/dev-server/vite',
              link: '/api/backstage-dev-server-vite',
            },
          ],
        },
      ],
    },
  },
})
