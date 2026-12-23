import {spawn} from 'child_process'
import fs from 'fs'
import path from 'path'

export type EditorLaunch =
  {ok: true; editor: string} | {ok: false; message: string}

/** Opens `file` at a position in the user's editor. */
export type LaunchEditor = (
  file: string,
  line: number,
  column: number,
) => EditorLaunch

/** Editors that run in a terminal: no use from a background server. */
const TERMINAL_EDITORS = new Set([
  'vi',
  'vim',
  'nvim',
  'nano',
  'pico',
  'emacs',
  'micro',
  'helix',
  'hx',
  'ed',
  'joe',
  'ne',
  'kak',
])

/** Tried in order when no editor is set. */
const KNOWN_EDITORS = [
  'cursor',
  'code',
  'code-insiders',
  'windsurf',
  'codium',
  'zed',
  'subl',
  'webstorm',
  'idea',
]

const VSCODE_LIKE = /^(code|code-insiders|cursor|windsurf|codium|vscodium)$/
const JETBRAINS =
  /^(webstorm|idea|phpstorm|pycharm|goland|rider|rubymine|clion)(64)?$/

function baseName(command: string): string {
  // The win32 version splits on both kinds of slash, on every platform.
  return path.win32
    .basename(command)
    .toLowerCase()
    .replace(/\.(exe|cmd|bat|sh)$/, '')
}

/** Looks a command up on PATH, honouring PATHEXT on Windows. */
export function findOnPath(
  command: string,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  if (path.isAbsolute(command)) {
    return fs.existsSync(command) ? command : undefined
  }
  const dirs = (env.PATH ?? env.Path ?? '')
    .split(path.delimiter)
    .filter(Boolean)
  // On Windows, `code` with no extension is VS Code's shell script for WSL;
  // only the PATHEXT variants can be started.
  const exts =
    process.platform === 'win32' && !path.extname(command)
      ? (env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM')
          .toLowerCase()
          .split(';')
          .filter(Boolean)
      : ['']
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, command + ext)
      try {
        if (fs.statSync(candidate).isFile()) return candidate
      } catch {}
    }
  }
  return undefined
}

/**
 * The editor that opened the terminal the server runs in, from the hints
 * VS Code and its forks leave in the environment.
 */
function editorFromTerminal(env: NodeJS.ProcessEnv): string | undefined {
  if (env.TERM_PROGRAM !== 'vscode') return undefined
  const hint = `${env.VSCODE_GIT_ASKPASS_NODE ?? ''} ${
    env.VSCODE_IPC_HOOK_CLI ?? ''
  }`.toLowerCase()
  if (hint.includes('cursor')) return 'cursor'
  if (hint.includes('windsurf')) return 'windsurf'
  if (hint.includes('insiders')) return 'code-insiders'
  if (hint.includes('vscodium')) return 'codium'
  return 'code'
}

/**
 * Which editor to use: `preferred`, else `BACKSTAGE_EDITOR`, `LAUNCH_EDITOR`,
 * `VISUAL` or `EDITOR` (terminal editors such as vim are skipped), else the
 * editor whose terminal started the server, else the first known editor on
 * PATH. Returns the command and any extra arguments it was given.
 */
export function pickEditor(
  preferred?: string,
  env: NodeJS.ProcessEnv = process.env,
): {command: string; args: string[]} | undefined {
  const configured = [
    preferred,
    env.BACKSTAGE_EDITOR,
    env.LAUNCH_EDITOR,
    env.VISUAL,
    env.EDITOR,
  ]
  for (const value of configured) {
    if (!value?.trim()) continue
    // A path with spaces, e.g. C:\Program Files\...\Code.exe, given whole.
    const whole = value.trim().replace(/^"(.*)"$/, '$1')
    if (path.isAbsolute(whole) && fs.existsSync(whole)) {
      return {command: whole, args: []}
    }
    const [command, ...args] = value.trim().split(/\s+/)
    if (TERMINAL_EDITORS.has(baseName(command))) continue
    const resolved = findOnPath(command, env)
    if (resolved) {
      // `code --wait` is common in EDITOR; waiting makes no sense here.
      return {
        command: resolved,
        args: args.filter((a) => a !== '--wait' && a !== '-w'),
      }
    }
  }
  for (const name of [editorFromTerminal(env), ...KNOWN_EDITORS]) {
    if (!name) continue
    const resolved = findOnPath(name, env)
    if (resolved) return {command: resolved, args: []}
  }
  return undefined
}

/** Arguments that open `file` at `line:column` in the given editor. */
export function editorArgs(
  command: string,
  file: string,
  line: number,
  column: number,
): string[] {
  const name = baseName(command)
  if (VSCODE_LIKE.test(name)) return ['-g', `${file}:${line}:${column}`]
  if (JETBRAINS.test(name)) {
    return ['--line', String(line), '--column', String(column), file]
  }
  if (name === 'zed' || name === 'subl' || name === 'sublime_text') {
    return [`${file}:${line}:${column}`]
  }
  return [file]
}

/** Quotes an argument for cmd.exe, which runs .cmd and .bat files. */
function quoteForCmd(arg: string): string {
  if (/[\r\n"%!^&|<>]/.test(arg)) {
    throw new Error(`Can't pass ${JSON.stringify(arg)} to a command safely.`)
  }
  return `"${arg}"`
}

/** What to pass to `spawn` to run a command found on PATH. */
export function launchable(
  command: string,
  args: string[],
): {
  command: string
  args: string[]
  options: {windowsVerbatimArguments?: boolean}
} {
  if (process.platform !== 'win32' || !/\.(cmd|bat)$/i.test(command)) {
    return {command, args, options: {}}
  }
  // Node won't spawn batch files directly; go through cmd.exe with every
  // argument quoted, as cross-spawn does.
  return {
    command: process.env.ComSpec ?? 'cmd.exe',
    args: [
      ...['/d', '/s', '/c'],
      `"${[command, ...args].map(quoteForCmd).join(' ')}"`,
    ],
    options: {windowsVerbatimArguments: true},
  }
}

/** Starts the editor detached, so it outlives (and never blocks) the server. */
function start(command: string, args: string[]) {
  const run = launchable(command, args)
  const child = spawn(run.command, run.args, {
    ...run.options,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  child.on('error', (e) =>
    console.warn(
      `Backstage dev server: couldn't start ${command}: ${e.message}`,
    ),
  )
  child.unref()
}

/** Default {@link LaunchEditor}: see {@link pickEditor} for how it chooses. */
export function createEditorLauncher(preferred?: string): LaunchEditor {
  return (file, line, column) => {
    const editor = pickEditor(preferred)
    if (!editor) {
      return {
        ok: false,
        message:
          'No editor found. Set BACKSTAGE_EDITOR to its command (for example `code`, `cursor` or `webstorm`) and restart the dev server.',
      }
    }
    try {
      start(editor.command, [
        ...editor.args,
        ...editorArgs(editor.command, file, line, column),
      ])
    } catch (e) {
      return {ok: false, message: (e as Error).message}
    }
    return {ok: true, editor: baseName(editor.command)}
  }
}
