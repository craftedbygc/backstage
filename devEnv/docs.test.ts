/**
 * Checks what goes stale in the docs site: links and their anchors (in pages,
 * and from the source, skills and changelog), demos, pictures and callouts.
 */
import fs from 'fs'
import path from 'path'
import fg from 'fast-glob'
import {resolveDocLink} from './agentDocs'
import {guideSections} from './guideSections'

const root = path.join(__dirname, '..')
const docsRoot = path.join(root, 'docs')
const read = (file: string) =>
  fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n')

const guidePages = fg.sync('guide/**/*.md', {cwd: docsRoot}).sort()

const isHidden = (page: string) =>
  /^---\n[^]*?^hidden: true$[^]*?^---$/m.test(read(`docs/${page}`))
const hiddenPages = new Set(guidePages.filter(isHidden))

/** The slugs VitePress gives headings (`slugify` of `@mdit-vue/shared`). */
const slugify = (heading: string) =>
  heading
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^(\d)/, '_$1')
    .toLowerCase()

const withoutFences = (markdown: string) =>
  markdown.replace(/^( *)(```|~~~)[\s\S]*?^\1\2$/gm, '')

const anchors = new Map(
  guidePages.map((page) => {
    const seen = new Map<string, number>()
    const slugs = [
      ...withoutFences(read(`docs/${page}`)).matchAll(/^#{1,6} (.+)$/gm),
    ].map(([, heading]) => {
      const slug = slugify(
        heading.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, ''),
      )
      const count = seen.get(slug) ?? 0
      seen.set(slug, count + 1)
      return count === 0 ? slug : `${slug}-${count}`
    })
    return [page, new Set(slugs)] as const
  }),
)

/** What is wrong with a link into the guide, if anything. */
function guideLinkProblem(docPath: string, anchor: string, from?: string) {
  const page = [docPath, docPath.replace(/\.md$/, '/index.md')].find((p) =>
    anchors.has(p),
  )
  if (!page) return 'no such page'
  if (hiddenPages.has(page) && !(from && hiddenPages.has(from))) {
    return 'a hidden page'
  }
  if (anchor && !anchors.get(page)!.has(decodeURI(anchor.slice(1)))) {
    return 'no such heading'
  }
}

/** Whether a page has this heading further down than its title. */
function isSectionNotTitle(docPath: string, slug: string) {
  const slugs = [...(anchors.get(docPath) ?? [])]
  return slugs.indexOf(slug) > 0
}

describe('guide pages', () => {
  test.each(guidePages)('%s', (page) => {
    const source = read(`docs/${page}`)
    const text = withoutFences(source)
    const problems: string[] = []

    if (!/^---\ntitle: .+\norder: \d+\n/.test(source)) {
      problems.push('needs `title` and `order` in its frontmatter')
    }
    if (!guideSections.some(({dir}) => page.startsWith(`guide/${dir}/`))) {
      problems.push('is in a folder that guideSections.ts does not list')
    }
    for (const [, words, target] of text.matchAll(
      /(?:\[([^\][]*))?\]\(([^)\s]+)\)/g,
    )) {
      const link = target.startsWith('#')
        ? {docPath: page, anchor: target}
        : resolveDocLink(page, target)
      if (!link?.docPath.startsWith('guide/')) continue
      const problem = guideLinkProblem(link.docPath, link.anchor, page)
      if (problem) problems.push(`links to ${target}: ${problem}`)
      // "See [Choosing lite or full](../lite/index.md)" has to land on it.
      const slug = slugify((words ?? '').replace(/[`*]/g, ''))
      if (!problem && !link.anchor && isSectionNotTitle(link.docPath, slug)) {
        problems.push(`links to ${target}, which needs #${slug}`)
      }
    }
    const shown = new Set<string>()
    for (const [, name] of text.matchAll(/<Demo(?:Link)?\s+name="([^"]*)"/g)) {
      const demo = `packages/playground/src/shared/${name}/index.html`
      if (!fs.existsSync(path.join(root, demo)))
        problems.push(`no demo ${name}`)
      if (shown.has(name)) problems.push(`shows the demo ${name} twice`)
      shown.add(name)
    }
    for (const [tag, name] of text.matchAll(/<Shot\s+name="([^"]*)"[^>]*>/g)) {
      if (!fs.existsSync(path.join(docsRoot, `shots/${name}.webp`))) {
        problems.push(
          `no picture ${name}: add it to devEnv/docsScreenshots/shots.ts`,
        )
      }
      if (!/ alt="[^"]{10,}"/.test(tag)) problems.push(`${name} needs an alt`)
    }
    // Prettier does this where it can read the code; not in prose and comments.
    for (const [code] of source.matchAll(
      /(?<![$=/>\-\w]|^ +)\{[\w'"]+\??[:,}][^\n]*/gm,
    )) {
      problems.push(`needs spaces inside the braces: ${code}`)
    }
    // Prettier joins these lines when there are no blank lines around them.
    for (const [line] of text.matchAll(/^.*:::.*$/gm)) {
      if (
        !/^:::( (info|tip|warning|danger|details|code-group)( .{1,60})?)?$/.test(
          line,
        )
      ) {
        problems.push(`broken callout: ${line}`)
      }
    }
    expect(problems).toEqual([])
  })
})

test('links to the guide in the source, skills and changelog work', () => {
  const files = fg.sync(
    [
      'README.md',
      'CHANGELOG.md',
      'docs/agents/*.md',
      'docs/public/*.py',
      'docs/.vitepress/**/*.{ts,vue}',
      'backstage/*/src/**/*.{ts,tsx}',
      'packages/*/{src,skills}/**/*.{ts,tsx,md}',
      'packages/*/*.md',
    ],
    {
      cwd: root,
      dot: true,
      ignore: [
        '**/*.test.ts',
        '**/node_modules/**',
        '**/dist/**',
        'docs/.vitepress/{cache,dist}/**',
      ],
    },
  )
  // Studio shows its button only to someone signed in to a versions server.
  const mayLinkToHidden = [
    'backstage/studio/src/toolbars/ConnectAgentButton.tsx',
  ]
  const problems: string[] = []
  for (const file of files) {
    for (const [link, target, anchor = ''] of read(file).matchAll(
      /(?:backstage\.unseen\.co\/docs\/|dist\/docs\/|\]\(|', '\/)(guide\/[\w\-/]*)(?:\.md)?(#[\w-]+)?/g,
    )) {
      const docPath = target.endsWith('/')
        ? `${target}index.md`
        : `${target}.md`
      const problem = guideLinkProblem(docPath, anchor)
      if (problem === 'a hidden page' && mayLinkToHidden.includes(file)) {
        continue
      }
      if (problem) problems.push(`${file}: ${link}: ${problem}`)
    }
  }
  expect(problems).toEqual([])
})

test('no demo links to a hidden page', () => {
  const demos = fg.sync('packages/playground/src/shared/*/index.html', {
    cwd: root,
  })
  const linking = demos.filter((file) => {
    const page = /name="playground:docs"\s+content="([^"#]*)/.exec(read(file))
    return page && guideLinkProblem(`guide/${page[1]}.md`, '')
  })
  expect(linking).toEqual([])
})
