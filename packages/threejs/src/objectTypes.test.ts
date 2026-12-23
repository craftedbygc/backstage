import {
  BatchedMesh,
  BoxGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  SkinnedMesh,
} from 'three'
import {getMaterialTypeLabel, getObjectTypeLabel} from './objectTypes'

describe('objectTypes', () => {
  it('names objects by flags and falls back to object.type', () => {
    const geometry = new BoxGeometry()
    const material = new MeshBasicMaterial()
    expect(getObjectTypeLabel(new Mesh(geometry, material))).toBe('Mesh')
    expect(getObjectTypeLabel(new InstancedMesh(geometry, material, 2))).toBe(
      'InstancedMesh',
    )
    expect(getObjectTypeLabel(new SkinnedMesh(geometry, material))).toBe(
      'SkinnedMesh',
    )
    expect(getObjectTypeLabel(new BatchedMesh(1, 1, 1, material))).toBe(
      'BatchedMesh',
    )
    expect(getObjectTypeLabel(new Group())).toBe('Group')
    expect(getObjectTypeLabel(new PointLight())).toBe('PointLight')
    expect(getObjectTypeLabel(new PerspectiveCamera())).toBe(
      'PerspectiveCamera',
    )
  })

  it('names materials and material arrays', () => {
    expect(getMaterialTypeLabel(new MeshStandardMaterial())).toBe(
      'MeshStandardMaterial',
    )
    expect(
      getMaterialTypeLabel([new MeshBasicMaterial(), new MeshBasicMaterial()]),
    ).toBe('2 materials')
  })
})
