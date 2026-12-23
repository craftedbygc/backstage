/** Just enough semver for the versions Backstage.js publishes. */
type Version = {release: number[]; pre: string[]}

function parse(version: string): Version | undefined {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(version)
  if (!match) return undefined
  return {
    release: match.slice(1, 4).map(Number),
    pre: match[4]?.split('.') ?? [],
  }
}

function compare(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) {
    if (a.release[i] !== b.release[i]) return a.release[i] - b.release[i]
  }
  // A release is newer than its prereleases.
  if (!a.pre.length || !b.pre.length) return b.pre.length - a.pre.length
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const [x, y] = [a.pre[i], b.pre[i]]
    if (x === y) continue
    if (x === undefined) return -1
    if (y === undefined) return 1
    const byNumber = Number(x) - Number(y)
    return Number.isNaN(byNumber) ? (x < y ? -1 : 1) : byNumber
  }
  return 0
}

/**
 * The dist-tags to ask about: `latest`, and for someone on a prerelease their
 * own channel too (`0.8.1-dev.2` follows `dev`).
 */
export function tagsFor(current: string): string[] {
  const channel = parse(current)?.pre[0]
  return channel ? ['latest', channel] : ['latest']
}

/**
 * The version worth telling someone on `current` about, given the registry's
 * dist-tags.
 */
export function pickUpdate(
  current: string,
  tags: Record<string, unknown>,
): string | undefined {
  const running = parse(current)
  if (!running) return undefined
  let best = {name: undefined as string | undefined, version: running}
  for (const tag of tagsFor(current)) {
    const name = tags[tag]
    const version = typeof name === 'string' ? parse(name) : undefined
    if (version && compare(version, best.version) > 0) {
      best = {name: name as string, version}
    }
  }
  return best.name
}
