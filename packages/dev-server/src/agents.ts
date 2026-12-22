/**
 * `backstage agents`: points coding agents (Claude Code, Codex, Cursor, …) at
 * the version-matched docs inside the installed package, by writing a marked
 * block into the project's `AGENTS.md` (and importing it from `CLAUDE.md`).
 *
 * It only ever runs when asked: there is deliberately no `postinstall`.
 */
import fs from 'fs'
import path from 'path'

export const PACKAGE_NAME = '@unseenco/backstage'
export const BLOCK_BEGIN = `<!-- BEGIN ${PACKAGE_NAME} -->`
export const BLOCK_END = `<!-- END ${PACKAGE_NAME} -->`
const VERSION_PATTERN = /<!-- backstage-version: ([^ ]+) -->/

/**
 * The installed package: walks up from `startDir` (the CLI's own folder) to
 * the `package.json` of `@unseenco/backstage`.
 */
export function findInstalledPackage(
  startDir: string,
): {dir: string; version: string} | undefined {
  let dir = startDir
  for (;;) {
    const file = path.join(dir, 'package.json')
    if (fs.existsSync(file)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(file, 'utf8'))
        if (pkg.name === PACKAGE_NAME && typeof pkg.version === 'string') {
          return {dir, version: pkg.version}
        }
      } catch {
        // Not JSON: keep looking.
      }
    }
    const parent = path.dirname(dir)
    if (parent === dir) return undefined
    dir = parent
  }
}

/** The docs index path to cite, relative to the project root, with `/`. */
export function docsIndexPath(projectDir: string, packageDir?: string) {
  const fallback = `node_modules/${PACKAGE_NAME}/dist/docs/AGENTS.md`
  if (!packageDir) return fallback
  const rel = path.relative(
    projectDir,
    path.join(packageDir, 'dist/docs/AGENTS.md'),
  )
  if (rel.startsWith('..') || path.isAbsolute(rel)) return fallback
  return rel.split(path.sep).join('/')
}

/** The package's `skills/` folder, next to `dist/` (no trailing slash). */
export function skillsDir(docsIndex: string) {
  return docsIndex
    .replace(/\/?dist\/docs\/AGENTS\.md$/, '/skills')
    .replace(/^\//, '')
}

/** How to install the workflow skills; `backstage agents` never installs them. */
export function skillsHint(docsIndex: string) {
  const dir = skillsDir(docsIndex)
  return `Workflow skills (backstage-setup, backstage-threejs, backstage-extension) ship in ${dir}/. The block above points agents at them. To install them into your agent, run \`npx @tanstack/intent@latest install\` or \`npx skills add ./${dir}\`. This command doesn't install them.`
}

export function agentsBlock(opts: {version: string; docsIndex: string}) {
  return [
    BLOCK_BEGIN,
    `<!-- backstage-version: ${opts.version} -->`,
    '## Backstage',
    '',
    `This project animates with Backstage (\`${PACKAGE_NAME}\` ${opts.version}), a fork of Theatre.js whose imports differ (\`@unseenco/backstage\`, not \`@theatre/core\`).`,
    `Before writing or changing Backstage code, read \`${opts.docsIndex}\`. It matches the installed version and maps the guide and API docs next to it.`,
    '',
    '- Never hand-edit sequence or keyframe data in Backstage state JSON files; change animation in Studio.',
    '- After editing a state JSON file, run `npx backstage validate`.',
    `- Workflow skills for setup, Three.js and Studio extensions: \`${skillsDir(
      opts.docsIndex,
    )}/*/SKILL.md\`.`,
    BLOCK_END,
  ].join('\n')
}

/** Finds the marked block, if any: `[start, end)` offsets in `content`. */
function findBlock(content: string): [number, number] | undefined {
  const start = content.indexOf(BLOCK_BEGIN)
  if (start === -1) return undefined
  const endMarker = content.indexOf(BLOCK_END, start)
  if (endMarker === -1) return undefined
  return [start, endMarker + BLOCK_END.length]
}

/** Inserts or replaces the block, keeping everything else in the file. */
export function upsertBlock(content: string | undefined, block: string) {
  if (content === undefined || content.trim() === '') return `${block}\n`
  const found = findBlock(content)
  if (found) {
    return content.slice(0, found[0]) + block + content.slice(found[1])
  }
  const newline = content.includes('\r\n') ? '\r\n' : '\n'
  const trimmed = content.replace(/\s+$/, '')
  return `${trimmed}${newline}${newline}${block.replace(
    /\n/g,
    newline,
  )}${newline}`
}

/** The version named in the block of `content`, or `undefined` if there is no block. */
export function blockVersion(
  content: string | undefined,
): string | null | undefined {
  if (content === undefined) return undefined
  const found = findBlock(content)
  if (!found) return undefined
  return VERSION_PATTERN.exec(content.slice(found[0], found[1]))?.[1] ?? null
}

/** Does `CLAUDE.md` already pull in `AGENTS.md`? */
export function claudeImportsAgents(content: string) {
  return /(^|\s)@\.?\/?AGENTS\.md\b/m.test(content)
}

export type AgentsMode = 'write' | 'check' | 'print'

export type AgentsResult = {
  exitCode: number
  messages: string[]
  stdout?: string
}

/** Runs `backstage agents` against `projectDir`. Pure apart from files there. */
export function runAgents(opts: {
  projectDir: string
  version: string
  packageDir?: string
  mode: AgentsMode
}): AgentsResult {
  const block = agentsBlock({
    version: opts.version,
    docsIndex: docsIndexPath(opts.projectDir, opts.packageDir),
  })
  const agentsFile = path.join(opts.projectDir, 'AGENTS.md')
  const claudeFile = path.join(opts.projectDir, 'CLAUDE.md')
  const read = (file: string) =>
    fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined
  const agents = read(agentsFile)

  if (opts.mode === 'print') {
    return {exitCode: 0, messages: [], stdout: `${block}\n`}
  }

  if (opts.mode === 'check') {
    const version = blockVersion(agents)
    if (version === undefined) {
      return {
        exitCode: 1,
        messages: [
          `AGENTS.md has no ${PACKAGE_NAME} block. Run: npx backstage agents`,
        ],
      }
    }
    if (version !== opts.version) {
      return {
        exitCode: 1,
        messages: [
          `AGENTS.md names ${PACKAGE_NAME} ${version ?? '(no version)'}, but ${
            opts.version
          } is installed. Run: npx backstage agents`,
        ],
      }
    }
    return {
      exitCode: 0,
      messages: [`AGENTS.md is up to date (${opts.version}).`],
    }
  }

  const messages: string[] = []
  const nextAgents = upsertBlock(agents, block)
  if (nextAgents !== agents) {
    fs.writeFileSync(agentsFile, nextAgents)
    messages.push(
      agents === undefined
        ? 'Created AGENTS.md with the Backstage block.'
        : 'Updated the Backstage block in AGENTS.md.',
    )
  } else {
    messages.push('AGENTS.md is already up to date.')
  }

  const claude = read(claudeFile)
  if (claude === undefined) {
    messages.push(
      'No CLAUDE.md found. Claude Code reads CLAUDE.md, not AGENTS.md: create one containing "@AGENTS.md", or rerun this after creating it.',
    )
  } else if (!claudeImportsAgents(claude)) {
    const newline = claude.includes('\r\n') ? '\r\n' : '\n'
    fs.writeFileSync(
      claudeFile,
      `${claude.replace(/\s+$/, '')}${
        claude.trim() ? newline + newline : ''
      }@AGENTS.md${newline}`,
    )
    messages.push('Added "@AGENTS.md" to CLAUDE.md.')
  }
  messages.push(skillsHint(docsIndexPath(opts.projectDir, opts.packageDir)))
  return {exitCode: 0, messages}
}

/**
 * One-line hint for `backstage dev` startup, or `undefined` when
 * `projectDir/AGENTS.md` already has the block for `version`. Without
 * `version`, any block counts as up to date.
 */
export function agentsHint(
  projectDir: string,
  version?: string,
): string | undefined {
  const file = path.join(projectDir, 'AGENTS.md')
  const content = fs.existsSync(file)
    ? fs.readFileSync(file, 'utf8')
    : undefined
  const found = blockVersion(content)
  if (found === undefined) {
    return 'Tip: run `npx backstage agents` so coding agents find the Backstage docs for this version.'
  }
  if (version === undefined || found === version) return undefined
  return `Tip: AGENTS.md points coding agents at Backstage ${
    found ?? '(no version)'
  }, but ${version} is installed. Run \`npx backstage agents\` to update it.`
}
