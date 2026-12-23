/** What the index page knows about a demo, read from its `index.html`. */
export type DemoEntry = {
  /** `shared` or `personal`: the folder it is in, and the start of its URL. */
  folder: string
  name: string
  title: string
  description: string
  /** Heading it is listed under. */
  group: string
  order: number
  /** Page of the guide, such as `manual/sheets`. */
  docs?: string
}

/** The index page's headings, in order. Any other group comes after these. */
export const DEMO_GROUPS = [
  'Showcase',
  'Basics',
  'Studio',
  'GSAP',
  'Anime.js',
  'Three.js',
  'Lite',
  'Personal',
  'Internal',
]

export function groupDemos(
  demos: DemoEntry[],
): Array<{name: string; demos: DemoEntry[]}> {
  const names = [...new Set([...DEMO_GROUPS, ...demos.map((d) => d.group)])]
  return names
    .map((name) => ({name, demos: demos.filter((d) => d.group === name)}))
    .filter((group) => group.demos.length > 0)
}

/** Demos that contain every word of the query, in any of their text. */
export function searchDemos(demos: DemoEntry[], query: string): DemoEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return demos.filter((demo) => {
    const text =
      `${demo.title} ${demo.name} ${demo.group} ${demo.description}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}
