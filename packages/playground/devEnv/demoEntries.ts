import fs from 'fs'
import path from 'path'
import type {DemoEntry} from '../src/home/demoList'

export function parseDemoHtml(
  html: string,
  {folder, name}: {folder: string; name: string},
): DemoEntry {
  const meta = (key: string) =>
    html.match(
      new RegExp(`<meta\\s+name="${key}"\\s+content="([^"]*)"`),
    )?.[1] || undefined
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1].split(' · ')[0]
  const isPersonal = folder === 'personal'
  return {
    folder,
    name,
    title: (isPersonal ? undefined : title?.trim()) || name,
    description: meta('description') ?? '',
    group: isPersonal ? 'Personal' : (meta('playground:group') ?? 'Other'),
    order: Number(meta('playground:order') ?? 100),
    docs: meta('playground:docs'),
  }
}

export function readDemoEntries(
  folder: string,
  htmlPaths: string[],
): DemoEntry[] {
  return htmlPaths
    .map((file) =>
      parseDemoHtml(fs.readFileSync(file, 'utf8'), {
        folder,
        name: path.basename(path.dirname(file)),
      }),
    )
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
}
