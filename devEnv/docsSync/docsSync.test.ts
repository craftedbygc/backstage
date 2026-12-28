/**
 * Lists in the docs that come from the code. A page marks one with the comments
 * `sync:shortcuts-global` and `/sync`, and `yarn docs:sync` fills in what's
 * between them. As a test, this fails when a page is behind.
 */
import {execFileSync} from 'child_process'
import fs from 'fs'
import path from 'path'
import fg from 'fast-glob'
import {shortcuts} from '@unseenco/backstage/studio/shortcuts/shortcuts'
import {settingDefs} from '@unseenco/backstage/studio/settings/definitions'
import type {SettingDef} from '@unseenco/backstage/studio/settings/definitions'
import {AI_TOOL_DEFINITIONS} from '../../packages/dev-server/src/aiToolDefinitions'
import {mcpToolList} from '../../packages/dev-server/src/mcpCore'
import {HELP as devServerHelp} from '../../packages/dev-server/src/cliHelp'
import {HELP as versionsHelp} from '../../packages/server/src/cliHelp'

// The same list whichever computer syncs it.
jest.mock('@unseenco/backstage/studio/utils/isMac', () => ({isMac: false}))

const root = path.join(__dirname, '../..')
const write = process.env.DOCS_SYNC === '1'

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows]
    .map((row) => `| ${row.join(' | ')} |`)
    .join('\n')

type Keys = {key: string; mod?: true; alt?: true; shift?: true}

const keyNames: Record<string, string> = {
  ' ': 'Space',
  ArrowLeft: '←',
  ArrowRight: '→',
}

const shortcutTable = (scope: (typeof shortcuts)[number]['scope']) =>
  table(
    ['Action', 'Keys'],
    shortcuts
      .filter((shortcut) => shortcut.scope === scope)
      // Versions aren't released yet.
      .filter((shortcut) => shortcut.id !== 'toggleVersions')
      .map(({label, keys}) => [
        label,
        (keys as readonly Keys[])
          .map((k) =>
            // On a Mac, Ctrl+Y is the system's own.
            k.key === 'y'
              ? '`Ctrl` + `Y` (not on a Mac)'
              : [
                  k.mod && '`Ctrl`/`Cmd`',
                  k.alt && '`Alt`/`Option`',
                  k.shift && '`Shift`',
                  `\`${keyNames[k.key] ?? (k.key.length === 1 ? k.key.toUpperCase() : k.key)}\``,
                ]
                  .filter(Boolean)
                  .join(' + '),
          )
          .join(' or '),
      ]),
  )

function settingChoices(def: SettingDef): string {
  switch (def.type) {
    case 'choice': {
      const options = def.options.map((option) => option.label)
      return options.length > 6
        ? `${options[0]} to ${options.at(-1)}`
        : options.join(', ')
    }
    case 'boolean':
      return 'On, off'
    case 'color':
      return 'A colour'
    case 'previewSizes':
      return 'Names and sizes'
  }
}

function settingDefault(def: SettingDef): string {
  if (def.type === 'choice') {
    return def.options.find((o) => o.value === def.default)?.label ?? ''
  }
  if (def.type === 'boolean') return def.default ? 'On' : 'Off'
  return def.type === 'color' ? `\`${def.default}\`` : 'Studio’s own'
}

const settingsTable = (scope: SettingDef['scope']) =>
  table(
    ['Setting', 'Choices', 'Default', 'What it does'],
    (Object.values(settingDefs) as SettingDef[])
      .filter((def) => def.scope === scope)
      .map((def) => [
        `**${def.label}**`,
        settingChoices(def),
        settingDefault(def),
        def.hint ?? '',
      ]),
  )

const firstSentence = (text: string) =>
  /^.*?[.](?=\s|$)/.exec(text)?.[0] ?? text

function toolsTable(kind: string) {
  const own = new Set<string>(AI_TOOL_DEFINITIONS.map((tool) => tool.name))
  const names = new Set(
    kind === 'session'
      ? mcpToolList()
          .map((tool) => tool.name)
          .filter((name) => !own.has(name))
      : AI_TOOL_DEFINITIONS.filter((tool) => tool.kind === kind).map(
          (tool) => tool.name,
        ),
  )
  return table(
    ['Tool', 'What it does'],
    mcpToolList()
      .filter((tool) => names.has(tool.name))
      .map((tool) => [
        `\`${tool.name}\``,
        firstSentence(tool.description).replace(/\|/g, '\\|'),
      ]),
  )
}

const helpBlock = (help: string) => `\`\`\`text\n${help.trim()}\n\`\`\``

const lists: Record<string, () => string> = {
  'shortcuts-global': () => shortcutTable('global'),
  'shortcuts-sequencer': () => shortcutTable('sequencer'),
  'settings-user': () => settingsTable('user'),
  'settings-project': () => settingsTable('project'),
  'tools-read': () => toolsTable('read'),
  'tools-edit': () => toolsTable('edit'),
  'tools-ui': () => toolsTable('ui'),
  'tools-preview': () => toolsTable('preview'),
  'tools-session': () => toolsTable('session'),
  'cli-backstage': () => helpBlock(devServerHelp),
  'cli-backstage-versions': () => helpBlock(versionsHelp),
}

/**
 * Every list in Prettier's layout, so formatting a page changes nothing. In a
 * process of its own: Prettier loads itself with `import()`, which Jest can't.
 */
const formatted: Record<string, string> = JSON.parse(
  execFileSync(
    process.execPath,
    [
      '-e',
      `const prettier = require('prettier')
      const lists = JSON.parse(require('fs').readFileSync(0, 'utf8'))
      const options = {parser: 'markdown', proseWrap: 'always'}
      Promise.all(
        Object.entries(lists).map(async ([name, text]) => [
          name,
          (await prettier.format(text, options)).trim(),
        ]),
      ).then((all) => console.log(JSON.stringify(Object.fromEntries(all))))`,
    ],
    {
      cwd: root,
      encoding: 'utf8',
      input: JSON.stringify(
        Object.fromEntries(
          Object.entries(lists).map(([name, list]) => [name, list()]),
        ),
      ),
    },
  ),
)

const used = new Set<string>()

test.each(fg.sync('docs/guide/**/*.md', {cwd: root}).sort())(
  '%s has the lists in the code',
  (page) => {
    const file = path.join(root, page)
    const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
    const names = [...source.matchAll(/^<!-- sync:([\w-]+) -->$/gm)].map(
      (m) => m[1],
    )
    if (names.length === 0) return
    let updated = source
    for (const name of names) {
      expect(Object.keys(lists)).toContain(name)
      used.add(name)
      updated = updated.replace(
        new RegExp(`(<!-- sync:${name} -->\n)[\\s\\S]*?(<!-- /sync -->)`),
        (_, open: string, close: string) =>
          `${open}\n${formatted[name]}\n\n${close}`,
      )
    }
    if (write) fs.writeFileSync(file, updated)
    // Behind the code? Run `yarn docs:sync`.
    else expect(source).toBe(updated)
  },
)

test('every list is in a page', () => {
  expect(Object.keys(lists).filter((name) => !used.has(name))).toEqual([])
})
