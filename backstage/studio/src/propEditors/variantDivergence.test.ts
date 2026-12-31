/*
 * @jest-environment jsdom
 */
import {types} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {setupTestProject} from '@unseenco/backstage-shared/testUtils'
import {setStudioActiveSequenceVariant} from '@unseenco/backstage/studio/utils/activeSequenceVariant'
import {propHasDivergedFromSavedState} from './propHasDivergedFromSavedState'

test(`a variant's custom value that lost a key of the default's has diverged`, async () => {
  const {project, projectPublic, studio} = await setupTestProject({
    definitionVersion: '0.4.0',
    revisionHistory: [],
    sheetsById: {
      A: {
        staticOverrides: {byObject: {Box: {data: {b: 2}}}},
        staticOverridesByVariant: {
          mobile: {byObject: {Box: {data: {a: 1, b: 2}}}},
        },
        variantObjectOverrides: {mobile: ['Box']},
      },
    },
  } as any)
  const sheet = projectPublic.sheet('A')
  sheet.declareSequenceVariants(['default', 'mobile'])
  const box = sheet.object('Box', {
    data: types.custom<any>('test/any', {
      default: {},
      sanitize: (json) =>
        typeof json === 'object' && json !== null ? json : undefined,
    }),
  })
  setStudioActiveSequenceVariant(privateAPI(sheet).address, 'mobile')
  const obj = privateAPI(box)
  expect(obj.template.project).toBe(project)
  expect(propHasDivergedFromSavedState(obj, ['data'])).toBe(false)

  studio.transaction(({set}) => {
    set(box.props.data, {a: 1})
  })

  expect(propHasDivergedFromSavedState(obj, ['data'])).toBe(true)
})
