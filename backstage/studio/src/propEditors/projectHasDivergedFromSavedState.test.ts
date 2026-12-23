/*
 * @jest-environment jsdom
 */
import type {
  ObjectAddressKey,
  SheetId,
} from '@unseenco/backstage-shared/utils/ids'
import {
  setupTestProject,
  setupTestSheet,
} from '@unseenco/backstage-shared/testUtils'
import globals from '@unseenco/backstage-shared/globals'
import type {ProjectState_Historic} from '@unseenco/backstage/projects/store/storeTypes'
import {
  projectHasDivergedFromSavedState,
  projectHasUnpublishedChanges,
  studioHasDivergedFromSavedState,
  studioHasUnpublishedChanges,
} from './projectHasDivergedFromSavedState'
import {setWrittenProjectState} from './savedProjectState'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'

const emptySheetState = {
  staticOverrides: {byObject: {}},
}

describe('projectHasDivergedFromSavedState', () => {
  test('returns false when in-memory state matches the loaded json state', async () => {
    const {obj} = await setupTestSheet(emptySheetState)

    expect(projectHasDivergedFromSavedState(obj.template.project)).toBe(false)
    expect(studioHasDivergedFromSavedState()).toBe(false)
  })

  test('treats state written by Publish as the new saved state', async () => {
    const {obj, objPublicAPI, studio} = await setupTestSheet(emptySheetState)

    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 42)
    })
    expect(projectHasDivergedFromSavedState(obj.template.project)).toBe(true)

    const projectId = obj.template.project.address.projectId as ProjectId
    setWrittenProjectState(projectId, studio.createContentOfSaveFile(projectId))
    expect(projectHasDivergedFromSavedState(obj.template.project)).toBe(false)
  })

  test('returns true when a prop is modified from the loaded json state', async () => {
    const {obj, objPublicAPI, studio} = await setupTestSheet(emptySheetState)

    studio.transaction(({set}) => {
      set(objPublicAPI.props.position.x, 42)
    })

    expect(projectHasDivergedFromSavedState(obj.template.project)).toBe(true)
    expect(studioHasDivergedFromSavedState()).toBe(true)
  })

  test('returns true when live historic state differs from config.state baseline', async () => {
    const savedSheetState = {
      staticOverrides: {
        byObject: {
          ['Box / 0' as ObjectAddressKey]: {
            pos: {x: 80, y: 120},
          },
        },
      },
    }
    const savedProjectState: ProjectState_Historic = {
      definitionVersion: globals.currentProjectStateDefinitionVersion,
      sheetsById: {
        ['Scene' as SheetId]: savedSheetState,
      },
      revisionHistory: ['dom-saved-state-demo'],
    }

    const {project, studio} = await setupTestProject(savedProjectState)
    studio.transaction(({drafts}) => {
      drafts.historic.coreByProject[project.address.projectId] = {
        ...savedProjectState,
        sheetsById: {
          ['Scene' as SheetId]: {
            staticOverrides: {
              byObject: {
                ['Box / 0' as ObjectAddressKey]: {
                  pos: {x: 200, y: 120},
                },
              },
            },
          },
        },
      }
    })

    expect(projectHasDivergedFromSavedState(project)).toBe(true)
    expect(studioHasDivergedFromSavedState()).toBe(true)
  })
})

// Studio Lite can't change a sequence.
const testFull = process.env.BACKSTAGE_LITE_TEST === '1' ? test.skip : test

describe('projectHasUnpublishedChanges', () => {
  async function setupWithoutState() {
    const {project, projectPublic, studio} = await setupTestProject()
    const sheet = projectPublic.sheet('Scene')
    const object = sheet.object('Box', {x: 0})
    return {project, studio, sheet, object}
  }

  test('is false for an untouched project with no saved state', async () => {
    const {project} = await setupWithoutState()

    expect(projectHasUnpublishedChanges(project)).toBe(false)
  })

  test('is true for edits with no saved state to mark them against', async () => {
    const {project, studio, object} = await setupWithoutState()
    studio.transaction(({set}) => set(object.props.x, 5))

    expect(projectHasUnpublishedChanges(project)).toBe(true)
    expect(studioHasUnpublishedChanges()).toBe(true)
    expect(projectHasDivergedFromSavedState(project)).toBe(false)

    const projectId = project.address.projectId as ProjectId
    setWrittenProjectState(projectId, studio.createContentOfSaveFile(projectId))
    expect(projectHasUnpublishedChanges(project)).toBe(false)
  })

  testFull('counts a change of sequence length alone', async () => {
    const {project, studio, sheet} = await setupWithoutState()
    studio.transaction((api) => {
      ;(
        api as any
      ).stateEditors.coreByProject.historic.sheetsById.sequence.setLength({
        ...sheet.address,
        length: 3,
      })
    })

    expect(projectHasUnpublishedChanges(project)).toBe(true)
  })
})
