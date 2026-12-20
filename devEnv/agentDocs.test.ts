import {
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
        '# Backstage {{version}}\n\nRead [projects](guide/manual/projects.md#state).',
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
    expect(index).toContain('[projects](./guide/manual/projects.md#state)')
    expect(index).toContain(
      '- [Projects](./guide/manual/projects.md): Creating a project, State',
    )
    expect(index).toContain(
      '- [@unseenco/backstage](./api/backstage-core.md): Runtime.',
    )
  })
})
