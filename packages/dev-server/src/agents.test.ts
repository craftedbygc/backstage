import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  agentsBlock,
  skillsDir,
  skillsHint,
  agentsHint,
  BLOCK_BEGIN,
  BLOCK_END,
  blockVersion,
  claudeImportsAgents,
  docsIndexPath,
  findInstalledPackage,
  runAgents,
  upsertBlock,
} from './agents'

function tempProject(files: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstage-agents-'))
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), {recursive: true})
    fs.writeFileSync(path.join(dir, name), content)
  }
  return dir
}

const read = (dir: string, name: string) =>
  fs.readFileSync(path.join(dir, name), 'utf8')

describe('upsertBlock', () => {
  const block = `${BLOCK_BEGIN}\nnew\n${BLOCK_END}`

  test('creates content for a missing or empty file', () => {
    expect(upsertBlock(undefined, block)).toBe(`${block}\n`)
    expect(upsertBlock('  \n', block)).toBe(`${block}\n`)
  })

  test('appends after existing content', () => {
    expect(upsertBlock('# Project\n\nNotes.\n', block)).toBe(
      `# Project\n\nNotes.\n\n${block}\n`,
    )
  })

  test('replaces only the block', () => {
    const before = `# Top\n\n${BLOCK_BEGIN}\nold\n${BLOCK_END}\n\n## After\n`
    expect(upsertBlock(before, block)).toBe(`# Top\n\n${block}\n\n## After\n`)
  })

  test('keeps CRLF files CRLF', () => {
    expect(upsertBlock('# Project\r\n', block)).toBe(
      `# Project\r\n\r\n${block.replace(/\n/g, '\r\n')}\r\n`,
    )
  })
})

describe('runAgents', () => {
  test('creates AGENTS.md and hints about CLAUDE.md when neither exists', () => {
    const dir = tempProject()
    const result = runAgents({projectDir: dir, version: '1.0.0', mode: 'write'})
    expect(result.exitCode).toBe(0)
    const agents = read(dir, 'AGENTS.md')
    expect(agents).toContain(BLOCK_BEGIN)
    expect(agents).toContain('@unseenco/backstage` 1.0.0')
    expect(agents).toContain(
      'node_modules/@unseenco/backstage/dist/docs/AGENTS.md',
    )
    expect(fs.existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false)
    expect(result.messages.join('\n')).toMatch(/CLAUDE\.md/)
  })

  test('updates the block on a new version and is idempotent', () => {
    const dir = tempProject({'AGENTS.md': '# Rules\n\nBe nice.\n'})
    runAgents({projectDir: dir, version: '1.0.0', mode: 'write'})
    runAgents({projectDir: dir, version: '1.1.0', mode: 'write'})
    const once = read(dir, 'AGENTS.md')
    expect(once.startsWith('# Rules\n\nBe nice.\n\n')).toBe(true)
    expect(once).toContain('1.1.0')
    expect(once).not.toContain('1.0.0')
    expect(once.split(BLOCK_BEGIN)).toHaveLength(2)

    const again = runAgents({projectDir: dir, version: '1.1.0', mode: 'write'})
    expect(read(dir, 'AGENTS.md')).toBe(once)
    expect(again.messages[0]).toMatch(/already up to date/)
  })

  test('adds @AGENTS.md to an existing CLAUDE.md once', () => {
    const dir = tempProject({'CLAUDE.md': '# Claude\n'})
    runAgents({projectDir: dir, version: '1.0.0', mode: 'write'})
    runAgents({projectDir: dir, version: '1.0.0', mode: 'write'})
    expect(read(dir, 'CLAUDE.md')).toBe('# Claude\n\n@AGENTS.md\n')
  })

  test('leaves a CLAUDE.md that already imports AGENTS.md alone', () => {
    const dir = tempProject({'CLAUDE.md': 'See @./AGENTS.md for rules.\n'})
    runAgents({projectDir: dir, version: '1.0.0', mode: 'write'})
    expect(read(dir, 'CLAUDE.md')).toBe('See @./AGENTS.md for rules.\n')
  })

  test('--check', () => {
    const dir = tempProject()
    expect(
      runAgents({projectDir: dir, version: '1.0.0', mode: 'check'}).exitCode,
    ).toBe(1)
    runAgents({projectDir: dir, version: '1.0.0', mode: 'write'})
    expect(
      runAgents({projectDir: dir, version: '1.0.0', mode: 'check'}).exitCode,
    ).toBe(0)
    const stale = runAgents({projectDir: dir, version: '2.0.0', mode: 'check'})
    expect(stale.exitCode).toBe(1)
    expect(stale.messages[0]).toMatch(/1\.0\.0.*2\.0\.0/)
  })

  test('--print writes nothing', () => {
    const dir = tempProject()
    const result = runAgents({projectDir: dir, version: '1.0.0', mode: 'print'})
    expect(result.stdout).toContain(BLOCK_BEGIN)
    expect(fs.existsSync(path.join(dir, 'AGENTS.md'))).toBe(false)
  })
})

describe('helpers', () => {
  test('blockVersion', () => {
    expect(blockVersion(undefined)).toBeUndefined()
    expect(blockVersion('# nothing')).toBeUndefined()
    expect(blockVersion(`${BLOCK_BEGIN}\n${BLOCK_END}`)).toBeNull()
  })

  test('claudeImportsAgents', () => {
    expect(claudeImportsAgents('@AGENTS.md')).toBe(true)
    expect(claudeImportsAgents('x\n@./AGENTS.md\n')).toBe(true)
    expect(claudeImportsAgents('read AGENTS.md')).toBe(false)
  })

  test('docsIndexPath follows the real install, inside the project only', () => {
    const project = path.join(os.tmpdir(), 'proj')
    expect(
      docsIndexPath(
        project,
        path.join(
          project,
          'node_modules/.pnpm/x/node_modules/@unseenco/backstage',
        ),
      ),
    ).toBe(
      'node_modules/.pnpm/x/node_modules/@unseenco/backstage/dist/docs/AGENTS.md',
    )
    expect(docsIndexPath(project, path.join(os.tmpdir(), 'elsewhere'))).toBe(
      'node_modules/@unseenco/backstage/dist/docs/AGENTS.md',
    )
  })

  test('findInstalledPackage walks up to @unseenco/backstage', () => {
    const dir = tempProject({
      'package.json': JSON.stringify({
        name: '@unseenco/backstage',
        version: '3.2.1',
      }),
      'dist/dev-server/x.js': '',
    })
    expect(findInstalledPackage(path.join(dir, 'dist/dev-server'))).toEqual({
      dir,
      version: '3.2.1',
    })
  })

  test('agentsHint', () => {
    const dir = tempProject()
    expect(agentsHint(dir)).toMatch(/npx backstage agents/)
    runAgents({projectDir: dir, version: '1.0.0', mode: 'write'})
    expect(agentsHint(dir)).toBeUndefined()
    expect(agentsHint(dir, '1.0.0')).toBeUndefined()
    expect(agentsHint(dir, '1.1.0')).toMatch(
      /Backstage 1\.0\.0, but 1\.1\.0 is installed\. Run `npx backstage agents`/,
    )
  })
})

describe('skills', () => {
  test('skillsDir sits next to dist/', () => {
    expect(
      skillsDir('node_modules/@unseenco/backstage/dist/docs/AGENTS.md'),
    ).toBe('node_modules/@unseenco/backstage/skills')
  })

  test('the block and the hint name the skills', () => {
    const docsIndex = 'node_modules/@unseenco/backstage/dist/docs/AGENTS.md'
    expect(agentsBlock({version: '1.0.0', docsIndex})).toContain(
      '`node_modules/@unseenco/backstage/skills/*/SKILL.md`',
    )
    expect(skillsHint(docsIndex)).toContain(
      'npx skills add ./node_modules/@unseenco/backstage/skills',
    )
  })

  test('write installs the backstage-studio skill for Claude Code', () => {
    const dir = tempProject({
      'node_modules/@unseenco/backstage/skills/backstage-studio/SKILL.md':
        '---\nname: backstage-studio\n---\nRead `node_modules/@unseenco/backstage/dist/docs/guide/manual/dev-server.md`.\n',
      'node_modules/@unseenco/backstage/skills/backstage-setup/SKILL.md':
        'setup',
    })
    const packageDir = path.join(dir, 'node_modules/@unseenco/backstage')
    const target = path.join(dir, '.claude/skills/backstage-studio/SKILL.md')
    const first = runAgents({
      projectDir: dir,
      version: '1.0.0',
      packageDir,
      mode: 'write',
    })
    expect(first.messages).toContain(
      'Installed the backstage-studio skill (Claude editing Studio over MCP) in .claude/skills/backstage-studio/SKILL.md.',
    )
    expect(fs.readFileSync(target, 'utf8')).toContain(
      '`node_modules/@unseenco/backstage/dist/docs/guide/manual/dev-server.md`',
    )
    // Only that skill.
    expect(fs.readdirSync(path.join(dir, '.claude/skills'))).toEqual([
      'backstage-studio',
    ])

    const again = runAgents({
      projectDir: dir,
      version: '1.0.0',
      packageDir,
      mode: 'write',
    })
    expect(again.messages).toContain(
      '.claude/skills/backstage-studio/SKILL.md is already up to date.',
    )
    fs.writeFileSync(target, 'old')
    expect(
      runAgents({projectDir: dir, version: '1.0.0', packageDir, mode: 'write'})
        .messages,
    ).toContain(
      'Updated the backstage-studio skill in .claude/skills/backstage-studio/SKILL.md.',
    )
  })

  test('the installed skill points at a hoisted install', () => {
    const dir = tempProject()
    const packageDir = fs.mkdtempSync(path.join(dir, 'pkg-'))
    fs.mkdirSync(path.join(packageDir, 'skills/backstage-studio'), {
      recursive: true,
    })
    fs.writeFileSync(
      path.join(packageDir, 'skills/backstage-studio/SKILL.md'),
      'See `node_modules/@unseenco/backstage/dist/docs/guide/x.md`.',
    )
    runAgents({projectDir: dir, version: '1.0.0', packageDir, mode: 'write'})
    expect(read(dir, '.claude/skills/backstage-studio/SKILL.md')).toBe(
      `See \`${path.basename(packageDir)}/dist/docs/guide/x.md\`.`,
    )
  })

  test('check and print install nothing', () => {
    const dir = tempProject({
      'node_modules/@unseenco/backstage/skills/backstage-studio/SKILL.md': 's',
    })
    const packageDir = path.join(dir, 'node_modules/@unseenco/backstage')
    runAgents({projectDir: dir, version: '1.0.0', packageDir, mode: 'check'})
    runAgents({projectDir: dir, version: '1.0.0', packageDir, mode: 'print'})
    expect(fs.existsSync(path.join(dir, '.claude'))).toBe(false)
  })
})
