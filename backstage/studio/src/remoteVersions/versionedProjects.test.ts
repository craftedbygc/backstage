import {
  isVersionedProject,
  STUDIO_PROJECT_ID,
  versionedProjects,
} from './versionedProjects'

describe('versionedProjects', () => {
  test('drops Studio’s own project, keeps the rest', () => {
    const projects = {a: 1, [STUDIO_PROJECT_ID]: 2, b: 3}
    expect(versionedProjects(projects)).toEqual({a: 1, b: 3})
  })

  test('isVersionedProject', () => {
    expect(isVersionedProject('Studio')).toBe(false)
    expect(isVersionedProject('My project')).toBe(true)
  })
})
