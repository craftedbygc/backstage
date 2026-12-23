/**
 * Turns the VitePress guide (`docs/guide/**`) and the generated API Markdown
 * into docs for coding agents:
 *
 * - `packages/backstage/dist/docs/` (see `packages/backstage/devEnv/packageDocs.ts`):
 *   plain Markdown with relative `.md` links, plus the `AGENTS.md` index
 * - `llms.txt` / `llms-full.txt` on the docs site (see `docs/.vitepress/config.ts`):
 *   the same index with absolute docs-site URLs
 *
 * No Node-only module APIs beyond `fs`/`path`, so VitePress' config bundler
 * can import it too.
 */
import fs from 'fs'
import path from 'path'

export const docsSiteUrl = 'https://backstage.unseen.co/docs'

export type DocPage = {
  /** Path relative to the docs root, with `/`, e.g. `guide/manual/projects.md`. */
  path: string
  title: string
  /** `##` headings, in order. */
  sections: string[]
  /** Markdown with VitePress-only syntax removed and links not yet rewritten. */
  markdown: string
}

/** Rewrites a link target found in `fromPath` (a docs-root-relative `.md` path). */
export type LinkMapper = (docPath: string, anchor: string) => string

function toPosix(p: string) {
  return p.split(path.sep).join('/')
}

/**
 * Resolves a VitePress link target to a docs-root-relative `.md` path, or
 * `undefined` for external links and in-page anchors.
 */
export function resolveDocLink(
  fromPath: string,
  target: string,
): {docPath: string; anchor: string} | undefined {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) {
    return undefined
  }
  const hashIndex = target.indexOf('#')
  const anchor = hashIndex === -1 ? '' : target.slice(hashIndex)
  let pathPart = hashIndex === -1 ? target : target.slice(0, hashIndex)
  if (pathPart === '') return undefined
  // VitePress `base` is `/docs/`; site-absolute links omit it.
  pathPart = pathPart.replace(/^\/docs\//, '/')
  let docPath = pathPart.startsWith('/')
    ? pathPart.slice(1)
    : path.posix.join(path.posix.dirname(fromPath), pathPart)
  if (docPath === '' || docPath.endsWith('/')) docPath += 'index.md'
  else if (!docPath.endsWith('.md')) docPath += '.md'
  return {docPath: path.posix.normalize(docPath), anchor}
}

/** Relative `.md` links, for docs read from disk. */
export function relativeLinkMapper(fromPath: string): LinkMapper {
  return (docPath, anchor) => {
    let rel = path.posix.relative(path.posix.dirname(fromPath), docPath)
    if (!rel.startsWith('.')) rel = `./${rel}`
    return rel + anchor
  }
}

/** Absolute docs-site URLs (VitePress `cleanUrls`). */
export const absoluteLinkMapper: LinkMapper = (docPath, anchor) => {
  const clean = docPath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
  return `${docsSiteUrl}/${clean}${anchor}`
}

/** Rewrites every Markdown link in `markdown` that points into the docs. */
export function rewriteLinks(
  markdown: string,
  fromPath: string,
  mapLink: LinkMapper,
): string {
  return markdown.replace(
    /(\]\()([^)\s]+)((?:\s+"[^"]*")?\))/g,
    (whole, open: string, target: string, close: string) => {
      const resolved = resolveDocLink(fromPath, target)
      if (!resolved) return whole
      return open + mapLink(resolved.docPath, resolved.anchor) + close
    },
  )
}

/**
 * Strips VitePress-only syntax: frontmatter, `:::` containers (kept as
 * blockquotes), `[[toc]]`, Vue `<script setup>`/`<style>` blocks and
 * capitalised Vue components outside code fences.
 */
export function stripVitePressSyntax(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1)
    if (end !== -1) lines.splice(0, end + 1)
  }
  const out: string[] = []
  let inFence = false
  let containerDepth = 0
  let skipBlock: string | undefined
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence
    if (inFence || /^\s*(```|~~~)/.test(line)) {
      out.push(containerDepth > 0 ? `> ${line}` : line)
      continue
    }
    if (skipBlock) {
      if (line.includes(skipBlock)) skipBlock = undefined
      continue
    }
    const blockStart = /^<(script|style)\b/.exec(line)
    if (blockStart) {
      if (!line.includes(`</${blockStart[1]}>`))
        skipBlock = `</${blockStart[1]}>`
      continue
    }
    if (line.trim() === '[[toc]]') continue
    const container = /^:::\s*(\w[\w-]*)?\s*(.*)$/.exec(line)
    if (container) {
      if (container[1] && container[1] !== 'code-group') {
        containerDepth++
        const kind = container[1][0].toUpperCase() + container[1].slice(1)
        out.push(`> **${container[2] ? `${kind}: ${container[2]}` : kind}**`)
        out.push('>')
      } else if (!container[1] && containerDepth > 0) {
        containerDepth--
      }
      continue
    }
    const cleaned = line.replace(/<\/?[A-Z][A-Za-z0-9]*(\s[^>]*)?\/?>/g, '')
    if (cleaned.trim() === '' && line.trim() !== '') continue
    out.push(containerDepth > 0 ? (cleaned ? `> ${cleaned}` : '>') : cleaned)
  }
  return (
    out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  )
}

function walkMarkdown(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkMarkdown(full))
    else if (entry.name.endsWith('.md')) out.push(full)
  }
  return out.sort()
}

/** Reads `docs/guide/**` as plain Markdown pages (links not rewritten). */
export function readGuidePages(docsRoot: string): DocPage[] {
  return walkMarkdown(path.join(docsRoot, 'guide')).map((file) => {
    const markdown = stripVitePressSyntax(fs.readFileSync(file, 'utf8'))
    const withoutFences = markdown.replace(/```[\s\S]*?```/g, '')
    return {
      path: toPosix(path.relative(docsRoot, file)),
      title:
        /^#\s+(.+)$/m.exec(withoutFences)?.[1].trim() ?? path.basename(file),
      sections: [...withoutFences.matchAll(/^##\s+(.+)$/gm)].map((m) =>
        m[1].trim(),
      ),
      markdown,
    }
  })
}

export type ApiPackagePage = {path: string; specifier: string; summary: string}

/**
 * Reads the package rows of the api-documenter `index.md` (after
 * `usePublishedSpecifiers`), e.g. `|  [@unseenco/backstage](./backstage-core.md) | … |`.
 */
export function readApiPackages(apiDir: string): ApiPackagePage[] {
  const indexPath = path.join(apiDir, 'index.md')
  if (!fs.existsSync(indexPath)) return []
  const rows = fs
    .readFileSync(indexPath, 'utf8')
    .matchAll(/^\|\s*\[([^\]]+)\]\(\.\/([^)]+)\)\s*\|\s*(.*?)\s*\|\s*$/gm)
  return [...rows].map((m) => ({
    specifier: m[1],
    path: `api/${m[2]}`,
    summary: m[3].replace(/<\/?code>/g, '`').replace(/<[^>]+>/g, ''),
  }))
}

/** Headings that say nothing about a page's content. */
const genericSections =
  /^(api|api reference|related|next steps|playground.*|community|install|set up|prerequisites|peer dependencies)$/i

/** Keeps the index small: it has a size limit, and every new page adds a line. */
const maxSectionsLength = 56

function pageLine(page: DocPage, link: string | undefined) {
  const sections = page.sections
    .filter((s) => !genericSections.test(s))
    .map((s) => s.replace(/^\d+\.\s*/, ''))
    .slice(0, 3)
    // The first always stays; the rest while the line is short.
    .filter(
      (_, i, all) =>
        i === 0 || all.slice(0, i + 1).join(', ').length <= maxSectionsLength,
    )
    .join(', ')
  if (link)
    return `- [${page.title}](${link})${sections ? `: ${sections}` : ''}`
  return `- \`${path.posix.basename(page.path)}\` ${page.title}${
    sections ? `: ${sections}` : ''
  }`
}

function firstSentence(text: string) {
  const match = /^(.*?[.!?])(\s|$)/.exec(text)
  return match ? match[1] : text
}

/**
 * Drops the padding Prettier adds to line up table columns. The index has a
 * size limit, and agents don't need the columns to line up.
 */
function unpadTables(markdown: string): string {
  return markdown.replace(/^\|.*\|[ \t]*$/gm, (row) =>
    row.replace(/ {2,}/g, ' ').replace(/-{4,}/g, '---'),
  )
}

/**
 * The agent index: the hand-written header (`docs/agents/header.md`) plus a
 * map of every guide page and API package page. `{{version}}` in the header
 * is replaced; links in the header are docs-root-relative (`guide/…md`).
 */
export function buildAgentIndex(opts: {
  header: string
  guidePages: DocPage[]
  apiPackages: ApiPackagePage[]
  /** Maps a docs-root-relative `.md` path to the link written in the index. */
  link: (docPath: string) => string
  /**
   * List pages as plain paths (compact, for an index read from disk) rather
   * than Markdown links (for llms.txt).
   */
  plainPaths?: boolean
  version?: string
  apiMemberPattern: string
}): string {
  const header = unpadTables(
    rewriteLinks(
      opts.header
        .replace(/\r\n/g, '\n')
        .replace(/\{\{version\}\}/g, opts.version ?? 'latest'),
      'index.md',
      (docPath, anchor) => opts.link(docPath) + anchor,
    ),
  ).trim()
  const groups = new Map<string, DocPage[]>()
  for (const page of opts.guidePages) {
    const group = page.path.split('/').slice(1, -1).join('/') || 'overview'
    groups.set(group, [...(groups.get(group) ?? []), page])
  }
  const order = (g: string) => (g === 'overview' ? '' : g)
  const lines = [header, '', '## File map', '']
  if (opts.plainPaths) {
    lines.push('Paths are relative to this file.', '')
  }
  for (const group of [...groups.keys()].sort((a, b) =>
    order(a).localeCompare(order(b)),
  )) {
    const folder = group === 'overview' ? 'guide/' : `guide/${group}/`
    lines.push(opts.plainPaths ? `### \`${folder}\`` : `### ${group}`, '')
    for (const page of groups.get(group)!) {
      lines.push(
        pageLine(page, opts.plainPaths ? undefined : opts.link(page.path)),
      )
    }
    lines.push('')
  }
  if (opts.apiPackages.length > 0) {
    lines.push('### API reference', '')
    for (const pkg of opts.apiPackages) {
      const target = opts.plainPaths
        ? `\`${pkg.path}\` ${pkg.specifier}`
        : `[${pkg.specifier}](${opts.link(pkg.path)})`
      const summary = firstSentence(pkg.summary)
      lines.push(`- ${target}${summary ? `: ${summary}` : ''}`)
    }
    lines.push('', opts.apiMemberPattern, '')
  }
  return lines.join('\n').trim() + '\n'
}

const llmsTitle = '# @unseenco/backstage {{version}}: notes for coding agents'
const llmsIntro =
  'Read this before writing Backstage code. These docs match the installed version; trust them over memory.'

/**
 * `llms.txt` and `llms-full.txt` for the docs site (https://llmstxt.org):
 * the agent index with absolute URLs, and every guide and API page
 * concatenated. `docsRoot` is `docs/`, with the API Markdown already
 * generated into `docs/api/`.
 */
export function buildLlmsFiles(docsRoot: string): {
  llms: string
  llmsFull: string
} {
  const header = fs.readFileSync(
    path.join(docsRoot, 'agents/header.md'),
    'utf8',
  )
  // The header is written for the copy inside an installed package; the
  // site's copy is not version-matched, so point readers at that one.
  const [title, intro, ...rest] = header.replace(/\r\n/g, '\n').split('\n\n')
  // Prettier wraps the intro, so compare it without its line breaks.
  if (title !== llmsTitle || intro?.replace(/\s+/g, ' ') !== llmsIntro) {
    throw new Error(
      'docs/agents/header.md no longer starts with the title and intro buildLlmsFiles() replaces; update both.',
    )
  }
  const siteHeader = [
    '# Backstage (@unseenco/backstage)',
    '',
    '> Motion design for the web: declare animatable props in code and edit values and keyframes in a visual editor (Studio). A fork of Theatre.js with different imports.',
    '',
    `These are the latest docs. In a project with the package installed, read \`node_modules/@unseenco/backstage/dist/docs/AGENTS.md\` instead: it matches the installed version. All guide and API pages in one file: ${docsSiteUrl}/llms-full.txt`,
    '',
    rest.join('\n\n'),
  ].join('\n')

  const guidePages = readGuidePages(docsRoot)
  const apiDir = path.join(docsRoot, 'api')
  const llms = buildAgentIndex({
    header: siteHeader,
    guidePages,
    apiPackages: readApiPackages(apiDir),
    link: (docPath) => absoluteLinkMapper(docPath, ''),
    apiMemberPattern: `Member pages are \`${docsSiteUrl}/api/<package>.<member>\`, e.g. \`${docsSiteUrl}/api/backstage-core.getproject\`; the package pages link to them.`,
  })

  const sections = guidePages.map((page) => ({
    url: absoluteLinkMapper(page.path, ''),
    markdown: rewriteLinks(page.markdown, page.path, absoluteLinkMapper),
  }))
  const apiFiles = fs.existsSync(apiDir)
    ? fs
        .readdirSync(apiDir)
        .filter((f) => f.endsWith('.md'))
        .sort()
    : []
  for (const file of apiFiles) {
    const docPath = `api/${file}`
    sections.push({
      url: absoluteLinkMapper(docPath, ''),
      markdown: rewriteLinks(
        stripVitePressSyntax(fs.readFileSync(path.join(apiDir, file), 'utf8')),
        docPath,
        absoluteLinkMapper,
      ),
    })
  }
  const llmsFull =
    sections
      .map(({url, markdown}) => `<!-- ${url} -->\n\n${markdown.trim()}\n`)
      .join('\n---\n\n')
      .trim() + '\n'
  return {llms, llmsFull}
}
