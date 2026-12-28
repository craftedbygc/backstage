import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  buildLlmsFiles,
  absoluteLinkMapper,
  buildAgentIndex,
  relativeLinkMapper,
  resolveDocLink,
  rewriteLinks,
  stripVitePressSyntax,
} from './agentDocs'

describe('resolveDocLink', () => {
  test.each([
    ['/api/backstage-core', 'api/backstage-core.md', ''],
    ['/api/', 'api/index.md', ''],
    ['/guide/manual/', 'guide/manual/index.md', ''],
    ['/docs/guide/manual/projects#state', 'guide/manual/projects.md', '#state'],
    ['./projects.md', 'guide/manual/projects.md', ''],
    ['../extensions/gsap.md#bridge', 'guide/extensions/gsap.md', '#bridge'],
    ['./sheets', 'guide/manual/sheets.md', ''],
  ])('%s', (target, docPath, anchor) => {
    expect(resolveDocLink('guide/manual/objects.md', target)).toEqual({
      docPath,
      anchor,
    })
  })

  test('leaves external links and anchors alone', () => {
    expect(resolveDocLink('guide/index.md', 'https://x.dev/a')).toBeUndefined()
    expect(resolveDocLink('guide/index.md', '#state')).toBeUndefined()
  })
})

describe('rewriteLinks', () => {
  const md =
    'See [state](/guide/manual/projects#state), [api](/api/backstage-core) and [web](https://x.dev).'

  test('relative', () => {
    expect(
      rewriteLinks(
        md,
        'guide/manual/objects.md',
        relativeLinkMapper('guide/manual/objects.md'),
      ),
    ).toBe(
      'See [state](./projects.md#state), [api](../../api/backstage-core.md) and [web](https://x.dev).',
    )
  })

  test('absolute', () => {
    expect(
      rewriteLinks(md, 'guide/manual/objects.md', absoluteLinkMapper),
    ).toBe(
      'See [state](https://backstage.unseen.co/docs/guide/manual/projects#state), [api](https://backstage.unseen.co/docs/api/backstage-core) and [web](https://x.dev).',
    )
  })
})

describe('stripVitePressSyntax', () => {
  test('drops frontmatter, components and script blocks; keeps containers as quotes', () => {
    const input = [
      '---',
      'outline: deep',
      '---',
      '# Title',
      '',
      '<script setup>',
      "import X from './X.vue'",
      '</script>',
      '<Badge text="new" />',
      '::: tip Keep it short',
      'Body line',
      ':::',
      '',
      '```html',
      '<Badge />',
      '```',
    ].join('\n')
    expect(stripVitePressSyntax(input)).toBe(
      [
        '# Title',
        '',
        '> **Tip: Keep it short**',
        '>',
        '> Body line',
        '',
        '```html',
        '<Badge />',
        '```',
        '',
      ].join('\n'),
    )
  })
})

describe('buildAgentIndex', () => {
  test('header placeholders, links and file map', () => {
    const index = buildAgentIndex({
      header:
        '# Backstage {{version}}\n\nRead [projects](guide/manual/projects.md#state).\n\n| Theatre.js | Backstage  |\n| ---------- | ---------- |\n| `core`     | `backstage` |',
      guidePages: [
        {
          path: 'guide/manual/projects.md',
          title: 'Projects',
          sections: ['Creating a project', 'State'],
          markdown: '',
        },
      ],
      apiPackages: [
        {
          path: 'api/backstage-core.md',
          specifier: '@unseenco/backstage',
          summary: 'Runtime.',
        },
      ],
      link: (docPath) => `./${docPath}`,
      version: '1.2.3',
      apiMemberPattern: 'Members: `api/<package>.<member>.md`.',
    })
    expect(index).toContain('# Backstage 1.2.3')
    expect(index).toContain(
      '| Theatre.js | Backstage |\n| --- | --- |\n| `core` | `backstage` |',
    )
    expect(index).toContain('[projects](./guide/manual/projects.md#state)')
    expect(index).toContain(
      '- [Projects](./guide/manual/projects.md): Creating a project, State',
    )
    expect(index).toContain(
      '- [@unseenco/backstage](./api/backstage-core.md): Runtime.',
    )
  })
})

test('the compact index lists a section on one line', () => {
  const page = (path: string) => ({
    path,
    title: path,
    sections: [],
    markdown: '',
  })
  const index = buildAgentIndex({
    header: '# Backstage',
    guidePages: [page('guide/studio/index.md'), page('guide/studio/easing.md')],
    apiPackages: [],
    link: (docPath) => docPath,
    plainPaths: true,
    apiMemberPattern: '',
  })
  expect(index).toContain(
    '- `guide/studio/` (using the editor, no code): index.md, easing.md',
  )
})

describe('buildLlmsFiles', () => {
  test('writes the index with absolute URLs and concatenates every page', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-llms-'))
    try {
      const write = (file: string, text: string) => {
        fs.mkdirSync(path.dirname(path.join(root, file)), {recursive: true})
        fs.writeFileSync(path.join(root, file), text)
      }
      // The real header, so a change to its first lines fails here first.
      write(
        'agents/header.md',
        fs.readFileSync(
          path.join(__dirname, '../docs/agents/header.md'),
          'utf8',
        ),
      )
      write(
        'guide/index.md',
        '# Guide\n\nSee [projects](./manual/projects.md#state).\n',
      )
      write(
        'guide/manual/projects.md',
        '---\ntitle: x\n---\n# Projects\n\n## State\n\nText.\n',
      )
      write(
        'api/index.md',
        '# API\n\n| Package | Description |\n| --- | --- |\n| [@unseenco/backstage](./backstage-core.md) | Core. More. |\n',
      )
      write(
        'api/backstage-core.md',
        '# core\n\n[getProject](./backstage-core.getproject.md)\n',
      )

      const {llms, llmsFull} = buildLlmsFiles(root)
      expect(llms.startsWith('# Backstage (@unseenco/backstage)\n\n> ')).toBe(
        true,
      )
      expect(llms).not.toContain('{{version}}')
      expect(llms).toContain(
        '[Projects](https://backstage.unseen.co/docs/guide/manual/projects)',
      )
      expect(llms).toContain(
        '- [@unseenco/backstage](https://backstage.unseen.co/docs/api/backstage-core): Core.',
      )
      expect(llms).not.toMatch(/\]\((?!https:)/)

      expect(llmsFull).toContain(
        '<!-- https://backstage.unseen.co/docs/guide/manual/projects -->\n\n# Projects',
      )
      expect(llmsFull).toContain(
        '[projects](https://backstage.unseen.co/docs/guide/manual/projects#state)',
      )
      expect(llmsFull).toContain(
        '[getProject](https://backstage.unseen.co/docs/api/backstage-core.getproject)',
      )
      expect(llmsFull).not.toContain('title: x')
    } finally {
      fs.rmSync(root, {recursive: true, force: true})
    }
  })
})
