/*
 * @jest-environment jsdom
 */
import {setupTestSheet} from '@unseenco/backstage-shared/testUtils'
import {controls} from '@unseenco/backstage/controls'

test('a visitor’s values are never saved', async () => {
  const {
    objPublicAPI: obj,
    project,
    studio,
  } = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const panel = controls([obj.props.position])
  panel.set(obj.props.position, {x: 5, y: 6})
  expect(obj.value.position).toEqual({x: 5, y: 6, z: 0})
  const saved = JSON.stringify(
    studio.createContentOfSaveFile(project.address.projectId),
  )
  expect(saved).not.toContain('position')
})

test('editing a prop in Studio takes over from the visitor', async () => {
  const {objPublicAPI: obj, studio} = await setupTestSheet({
    staticOverrides: {byObject: {}},
  })
  const panel = controls([obj.props.position])
  panel.set(obj.props.position, {x: 5, y: 6})

  studio.transaction(({set}) => set(obj.props.position.x, 9))
  expect(obj.value.position).toEqual({x: 9, y: 6, z: 0})
  studio.transaction(({unset}) => unset(obj.props.position.y))
  expect(obj.value.position).toEqual({x: 9, y: 0, z: 0})
  expect(panel.toJSON()).toEqual({})
})
