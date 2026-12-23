import {AxesHelper, GridHelper, Group, Mesh, MeshBasicMaterial} from 'three'
import {
  excludeFromMaterialOverride,
  isHelperObject,
  isUnderHelperObject,
  markDevtoolsObject,
} from './debugObjects'

describe('debugObjects', () => {
  it('treats three helpers as helper objects', () => {
    expect(isHelperObject(new GridHelper())).toBe(true)
    expect(isHelperObject(new AxesHelper())).toBe(true)
    expect(isHelperObject(new Group())).toBe(false)
  })

  it('recognises TransformControls flags and the devtools mark', () => {
    const root = new Group() as Group & {isTransformControlsRoot?: boolean}
    root.isTransformControlsRoot = true
    expect(isHelperObject(root)).toBe(true)

    const marked = new Group()
    expect(isHelperObject(marked)).toBe(false)
    markDevtoolsObject(marked)
    expect(isHelperObject(marked)).toBe(true)
  })

  it('checks ancestors in isUnderHelperObject', () => {
    const grid = new GridHelper()
    const child = new Group()
    grid.add(child)
    expect(isUnderHelperObject(child)).toBe(true)
    expect(isUnderHelperObject(new Group())).toBe(false)
  })

  it('opts materials out of overrides when the field exists', () => {
    const material = new MeshBasicMaterial()
    const mesh = new Mesh(undefined, material)
    excludeFromMaterialOverride(mesh)
    if ('allowOverride' in material) {
      expect(material.allowOverride).toBe(false)
    }
  })
})
