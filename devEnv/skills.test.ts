import fs from 'fs'
import path from 'path'

const root = path.join(__dirname, '..')
const skillsDir = path.join(root, 'packages/backstage/skills')
const skills = fs.readdirSync(skillsDir)

/** The Agent Skills format: `name` and `description` frontmatter, then the body. */
function parse(file: string) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)
  if (!match) throw new Error(`${file}: missing frontmatter`)
  const fields = Object.fromEntries(
    match[1].split('\n').map((line) => {
      const i = line.indexOf(':')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    }),
  )
  return {fields, body: match[2]}
}

describe('packages/backstage/skills', () => {
  test('ships the five workflow skills', () => {
    expect(skills.sort()).toEqual([
      'backstage-extension',
      'backstage-setup',
      'backstage-studio',
      'backstage-theme',
      'backstage-threejs',
    ])
  })

  test.each(skills)('%s has valid frontmatter', (name) => {
    const {fields} = parse(path.join(skillsDir, name, 'SKILL.md'))
    expect(Object.keys(fields).sort()).toEqual(['description', 'name'])
    expect(fields.name).toBe(name)
    expect(fields.description.length).toBeGreaterThan(50)
    expect(fields.description.length).toBeLessThanOrEqual(1024)
    // Plain YAML scalar: a `: ` or leading quote would change its meaning.
    expect(fields.description).not.toMatch(/: |^["']/)
  })

  test.each(skills)('%s links only to guide pages that exist', (name) => {
    const {body} = parse(path.join(skillsDir, name, 'SKILL.md'))
    const pages = [...body.matchAll(/dist\/docs\/guide\/([\w/-]+\.md)/g)]
    expect(pages.length).toBeGreaterThan(0)
    for (const [, page] of pages) {
      expect(fs.existsSync(path.join(root, 'docs/guide', page))).toBe(true)
    }
  })
})
