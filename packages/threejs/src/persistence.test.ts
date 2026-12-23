import {PerspectiveCamera} from 'three'
import {createInitialDevtoolsStateFromCamera} from './persistence'

describe('createInitialDevtoolsStateFromCamera', () => {
  it('starts with the newer flags at their defaults', () => {
    const state = createInitialDevtoolsStateFromCamera(new PerspectiveCamera())
    expect(state.snapEnabled).toBe(false)
    expect(state.lightHelpersEnabled).toBe(false)
    expect(state.activeCameraName).toBe('')
    expect(state.selectionBoxEnabled).toBe(true)
  })
})
