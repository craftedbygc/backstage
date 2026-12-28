import fs from 'fs'
import path from 'path'

/** Folder, under the config file's folder, that holds the dev server's own files. */
export const DEV_SERVER_DATA_DIR = '.backstage'

/** How many earlier copies of each state file are kept by default. */
export const DEFAULT_BACKUP_COUNT = 10

/** Project ids can hold any character; keep folder names portable. */
export function folderNameFor(projectId: string): string {
  const safe = projectId.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '_')
  return safe || '_'
}

/** `2026-12-19T14-03-22-123Z`: sorts by time and is valid on every filesystem. */
function timestamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-')
}

/**
 * Makes `<root>/.backstage/` with a `.gitignore` that ignores everything in
 * it, so backups and the MCP token never end up in a commit without touching the project's own
 * `.gitignore`.
 */
export function ensureDataDir(root: string): string {
  const dir = path.join(root, DEV_SERVER_DATA_DIR)
  fs.mkdirSync(dir, {recursive: true})
  const ignore = path.join(dir, '.gitignore')
  if (!fs.existsSync(ignore)) {
    fs.writeFileSync(
      ignore,
      '# Written by the Backstage dev server: local files, never committed.\n*\n',
      'utf8',
    )
  }
  return dir
}

export function backupDirFor(root: string, projectId: string): string {
  return path.join(
    root,
    DEV_SERVER_DATA_DIR,
    'backups',
    folderNameFor(projectId),
  )
}

/**
 * Copies `file` into `.backstage/backups/<projectId>/` before it is replaced,
 * then deletes all but the newest `keep` copies. Does nothing when `keep` is 0,
 * the file doesn't exist yet, or its contents equal `nextContents`.
 *
 * @returns the backup's path, or undefined when none was made
 */
export function backupBeforeWrite(opts: {
  root: string
  projectId: string
  file: string
  nextContents: string
  keep: number
  now?: Date
}): string | undefined {
  const {root, projectId, file, nextContents, keep} = opts
  if (keep <= 0 || !fs.existsSync(file)) return undefined
  const current = fs.readFileSync(file, 'utf8')
  if (current === nextContents) return undefined

  ensureDataDir(root)
  const dir = backupDirFor(root, projectId)
  fs.mkdirSync(dir, {recursive: true})

  let name = `${timestamp(opts.now ?? new Date())}.json`
  // Two writes in the same millisecond: keep both. `_` sorts after `.`, so
  // the later copy still sorts last.
  for (let n = 1; fs.existsSync(path.join(dir, name)); n++) {
    name = `${timestamp(opts.now ?? new Date())}_${n}.json`
  }
  const backup = path.join(dir, name)
  fs.writeFileSync(backup, current, 'utf8')

  pruneBackups(dir, keep)
  return backup
}

/** Deletes all but the newest `keep` backups in `dir`. */
export function pruneBackups(dir: string, keep: number) {
  const names = fs
    .readdirSync(dir)
    .filter((n) => n.endsWith('.json'))
    .sort()
  for (const name of names.slice(0, Math.max(0, names.length - keep))) {
    fs.rmSync(path.join(dir, name), {force: true})
  }
}
