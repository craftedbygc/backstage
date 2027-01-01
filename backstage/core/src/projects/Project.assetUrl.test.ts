/*
 * @jest-environment jsdom
 */
import {getProject} from '@unseenco/backstage'
import globals from '@unseenco/backstage-shared/globals'

// Without Studio, as on a published page
it.each([
  [undefined, '/photo.png'],
  ['/art/', '/art/photo.png'],
])('with baseUrl %p, gets %p', async (baseUrl, url) => {
  const project = getProject(`Assets ${url}`, {
    state: {
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      revisionHistory: [],
      sheetsById: {},
    },
    assets: {baseUrl},
  })
  await project.ready
  expect(project.getAssetUrl({type: 'image', id: 'photo.png'})).toBe(url)
})
