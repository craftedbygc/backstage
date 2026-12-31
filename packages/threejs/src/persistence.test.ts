import {getProject} from '@unseenco/backstage'
import {PerspectiveCamera} from 'three'
import {
  createActiveSceneStateObject,
  createInitialDevtoolsStateFromCamera,
  detachDevtoolsSheetObjects,
} from './persistence'
import type {StudioLike} from './persistence'

describe('createInitialDevtoolsStateFromCamera', () => {
  it('starts with the newer flags at their defaults', () => {
    const state = createInitialDevtoolsStateFromCamera(new PerspectiveCamera())
    expect(state.snapEnabled).toBe(false)
    expect(state.lightHelpersEnabled).toBe(false)
    expect(state.fogEnabled).toBe(false)
    expect(state.activeCameraName).toBe('')
    expect(state.transformMode).toBe('translate')
    expect(state.transformSpace).toBe('world')
    expect(state.viewMode).toBe('shaded')
    expect(state.isolatedObject).toBe('')
    expect(state.selectionBoxEnabled).toBe(true)
  })
})

describe('detachDevtoolsSheetObjects', () => {
  it('keeps what newer devtools use, and their listeners', () => {
    const project = getProject('Devtools state')
    const studio = {getStudioProject: () => project} as unknown as StudioLike
    const getObjects = () => project.getSheets()[0].getObjects()

    const old = createActiveSceneStateObject(studio, 'Scene')
    const current = createActiveSceneStateObject(studio, 'Scene')
    const onDetach = jest.fn()
    getObjects()[0].onDetach(onDetach)

    detachDevtoolsSheetObjects([old])
    expect(onDetach).not.toHaveBeenCalled()
    expect(getObjects()).toEqual([current])

    detachDevtoolsSheetObjects([current])
    expect(onDetach).toHaveBeenCalledTimes(1)
    expect(getObjects()).toEqual([])

    // Built again, they start over
    const next = createActiveSceneStateObject(studio, 'Scene')
    expect(getObjects()).toEqual([next])
    detachDevtoolsSheetObjects([next])
    expect(getObjects()).toEqual([])
  })
})
