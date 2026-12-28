/**
 * Versions aren't released yet, so nothing in the API reference lists them:
 * their pages get `hidden: true` (see `docs/README.md`), and the tables that
 * link to them lose those rows. To show them again, delete this file and its
 * call in `generate-api-reference.mjs`.
 */
import fs from 'node:fs'
import path from 'node:path'

const unreleased =
  /^backstage-studio\..*(remoteversion|versionsprovider|versions_endpoint|publishrequest|saveversion|versionpatch|versionstatus)/

export function hideUnreleasedApi(dir) {
  for (const file of fs.readdirSync(dir)) {
    const page = path.join(dir, file)
    const source = fs.readFileSync(page, 'utf8').replace(/\r\n/g, '\n')
    const shown = unreleased.test(file)
      ? `---\nhidden: true\n---\n\n${source}`
      : source
          .split('\n')
          .filter((line) => {
            const target = /^\|\s*\[[^\]]+\]\(\.\/([^)]+)\)/.exec(line)?.[1]
            return !target || !unreleased.test(target)
          })
          .join('\n')
    if (shown !== source) fs.writeFileSync(page, shown)
  }
}
