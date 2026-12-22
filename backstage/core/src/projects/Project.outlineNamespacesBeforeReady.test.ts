/*
 * @jest-environment jsdom
 */
import '@unseenco/backstage/studio'
import {getProject} from '@unseenco/backstage'
import {privateAPI} from '@unseenco/backstage/privateAPIs'
import {val} from '@unseenco/backstage/dataverse'
import type {ProjectId, SheetId} from '@unseenco/backstage-shared/utils/ids'
import globals from '@unseenco/backstage-shared/globals'
import getStudio from '@unseenco/backstage/studio/getStudio'

describe('declareOutlineNamespace before the project is ready', () => {
  test('does not throw with Studio attached, and applies the config once ready', async () => {
    const project = getProject('outline-before-ready', {
      state: {
        sheetsById: {},
        definitionVersion: globals.currentProjectStateDefinitionVersion,
        revisionHistory: [],
      },
    })
    const sheet = project.sheet('Scene')

    const studio = getStudio()!
    void studio.initialize({usePersistentStorage: false})

    // Studio is attached but the project's state does not exist yet.
    expect(privateAPI(project).isReady()).toBe(false)
    expect(() =>
      sheet.declareOutlineNamespace('Props', {collapsed: true}),
    ).not.toThrow()

    await project.ready

    const ahistoric = val(
      studio.atomP.ahistoric.coreByProject['outline-before-ready' as ProjectId],
    )
    expect(
      ahistoric?.sheetsById?.['Scene' as SheetId]?.outlineNamespaces?.['Props'],
    ).toMatchObject({defaultCollapsed: true})
    expect(privateAPI(project).isReady()).toBe(true)
  })
})
