import fs from 'node:fs'
import path from 'node:path'
import {defineConfig} from 'vitepress'
import {buildLlmsFiles} from '../../devEnv/agentDocs'

const guideSidebar = [
  {text: 'Overview', link: '/guide/'},
  {text: 'Concepts', link: '/guide/concepts'},
  {
    text: 'Getting started',
    collapsed: false,
    items: [
      {text: 'Overview', link: '/guide/getting-started/'},
      {text: 'With THREE.js', link: '/guide/getting-started/with-three-js'},
      {text: 'With HTML / SVG', link: '/guide/getting-started/with-html'},
      {
        text: 'With React Three Fiber',
        link: '/guide/getting-started/with-react-three-fiber',
      },
    ],
  },
  {
    text: 'Manual',
    collapsed: false,
    items: [
      {text: 'Overview', link: '/guide/manual/'},
      {text: 'Projects', link: '/guide/manual/projects'},
      {text: 'Sheets', link: '/guide/manual/sheets'},
      {
        text: 'Sheet sequence variants',
        link: '/guide/manual/sheet-variants',
      },
      {
        text: 'Sheet sequence modes',
        link: '/guide/manual/sheet-modes',
      },
      {text: 'Sheet objects', link: '/guide/manual/objects'},
      {text: 'Shared objects', link: '/guide/manual/shared-objects'},
      {
        text: 'Objects made in Studio',
        link: '/guide/manual/created-objects',
      },
      {
        text: 'Linking props (showPropsOf)',
        link: '/guide/manual/show-props-of',
      },
      {text: 'Prop types', link: '/guide/manual/prop-types'},
      {text: 'Sequences', link: '/guide/manual/sequences'},
      {text: 'Animation clips', link: '/guide/manual/animation-clips'},
      {text: 'Camera paths', link: '/guide/manual/camera-paths'},
      {text: 'Assets', link: '/guide/manual/assets'},
      {text: 'Studio', link: '/guide/manual/studio'},
      {text: 'Details buttons', link: '/guide/manual/details-buttons'},
      {
        text: 'Saving and shipping state',
        link: '/guide/manual/saving-state',
      },
      {text: 'Dev server', link: '/guide/manual/dev-server'},
      {text: 'Remote versions', link: '/guide/manual/remote-versions'},
      {
        text: 'Keyboard & mouse',
        link: '/guide/manual/keyboard-shortcuts',
      },
      {
        text: 'Runtime lifecycle',
        link: '/guide/manual/runtime-lifecycle',
      },
      {
        text: 'Authoring extensions',
        link: '/guide/manual/authoring-extensions',
      },
      {text: 'Coding agents', link: '/guide/manual/coding-agents'},
      {text: 'Advanced', link: '/guide/manual/advanced'},
    ],
  },
  {
    text: 'Backstage Lite',
    collapsed: false,
    items: [
      {text: 'Overview', link: '/guide/backstage-lite/'},
      {
        text: 'Choosing lite or full',
        link: '/guide/backstage-lite/choosing-lite-or-full',
      },
      {text: 'Getting started', link: '/guide/backstage-lite/getting-started'},
      {text: 'Variants', link: '/guide/backstage-lite/variants'},
      {text: 'Three.js', link: '/guide/backstage-lite/three-js'},
      {
        text: 'Upgrading to full',
        link: '/guide/backstage-lite/upgrading-to-full',
      },
    ],
  },
  {
    text: 'Extensions',
    collapsed: false,
    items: [
      {text: 'Overview', link: '/guide/extensions/'},
      {text: 'Three.js', link: '/guide/extensions/threejs'},
      {text: 'GSAP', link: '/guide/extensions/gsap'},
      {text: 'Anime.js', link: '/guide/extensions/animejs'},
    ],
  },
]

export default defineConfig({
  title: 'Backstage.js',
  description: 'Guides and API reference for Backstage.js',
  /** Production and preview deploys live under /docs/ on the unified Netlify site. */
  base: '/docs/',
  cleanUrls: true,
  srcExclude: ['README.md', 'agents/**'],
  /** llms.txt (agent index, absolute URLs) and llms-full.txt (every page). */
  buildEnd(siteConfig) {
    const {llms, llmsFull} = buildLlmsFiles(siteConfig.srcDir)
    fs.writeFileSync(path.join(siteConfig.outDir, 'llms.txt'), llms)
    fs.writeFileSync(path.join(siteConfig.outDir, 'llms-full.txt'), llmsFull)
  },
  themeConfig: {
    nav: [
      {text: 'Home', link: '/'},
      {text: 'Guide', link: '/guide/'},
      {text: 'API reference', link: '/api/'},
    ],
    sidebar: {
      '/guide/': [{text: 'Guide', items: guideSidebar}],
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
    socialLinks: [
      {
        icon: 'github',
        link: 'https://github.com/craftedbygc/backstage',
      },
    ],
  },
})
