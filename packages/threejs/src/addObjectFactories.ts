import {types} from '@unseenco/backstage'
import type {ISheet, ISheetFactory, ISheetObject} from '@unseenco/backstage'
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import type {BufferGeometry} from 'three'
import {autoAddObject} from './autoAddObject'
import type {AutoAddObjectOptions} from './autoAddObject'

/** Options for {@link addObjectFactory}. */
export type AddObjectFactoryOptions<T extends Object3D = Object3D> = Omit<
  AutoAddObjectOptions,
  'objectKey' | 'namespace'
> & {
  /** Called once a new object is in the scene and on the sheet. */
  onAdd?: (object: T, sheetObject: ISheetObject) => void
  /**
   * Called when an object leaves the scene, to free what it doesn't share with
   * others: its geometry, material or textures.
   */
  onRemove?: (object: T) => void
}

/**
 * Lets people add a kind of Three.js object from Studio's outline. Each one is
 * made with `create`, added to `parent`, and registered with
 * {@link autoAddObject}. Deleting or undoing it takes it out again.
 *
 * Register it in production too: the saved objects are made with it.
 *
 * @param parent - What the objects are added to, usually the scene
 * @param sheet - Backstage sheet that owns them
 * @param name - What Studio calls it. Saved with each object, so don't rename it
 * @param create - Returns a new object each time. For a model that has to load,
 * return an empty `Group` and add the model to it later
 * @param options - `autoAddObject` options, `onAdd` and `onRemove`
 * @returns The factory: its `objects`, and `onChange()` to follow them
 *
 * @example
 * ```ts
 * addObjectFactory(scene, sheet, 'Tree', () => treeModel.clone())
 * ```
 */
export function addObjectFactory<T extends Object3D>(
  parent: Object3D,
  sheet: ISheet,
  name: string,
  create: () => T,
  options: AddObjectFactoryOptions<T> = {},
): ISheetFactory {
  if (!parent) {
    throw new Error('addObjectFactory() requires a Three.js parent object.')
  }
  if (!sheet) {
    throw new Error('addObjectFactory() requires a Backstage sheet.')
  }
  const {onAdd, onRemove, ...autoAddOptions} = options

  return sheet.factory(name, ({key, sheet: ownSheet}) => {
    const object = create()
    if (!object.name) object.name = key
    parent.add(object)
    try {
      const sheetObject = autoAddObject(object, ownSheet, {
        ...autoAddOptions,
        objectKey: key,
      })
      onAdd?.(object, sheetObject)
    } catch (error) {
      object.removeFromParent()
      throw error
    }
    return () => {
      object.removeFromParent()
      onRemove?.(object)
    }
  })
}

/** In front of the origin and curved, so that it is easy to see and to pick up. */
const NEW_PATH: Array<[number, number, number]> = [
  [-4, 1.5, 4],
  [0, 2, 6],
  [4, 1.5, 4],
]

const SHAPES: Record<string, () => BufferGeometry> = {
  Box: () => new BoxGeometry(1, 1, 1),
  Sphere: () => new SphereGeometry(0.5, 48, 24),
  Plane: () => new PlaneGeometry(1, 1),
  Cylinder: () => new CylinderGeometry(0.5, 0.5, 1, 48),
  Cone: () => new ConeGeometry(0.5, 1, 48),
  Torus: () => new TorusGeometry(0.4, 0.15, 24, 64),
}

/** The kinds {@link addObjectFactories} can register. */
export type BasicObjectKind = 'Point' | 'Light' | 'Mesh' | 'Path'

/** Options for {@link addObjectFactories}. */
export type AddObjectFactoriesOptions<
  Kind extends BasicObjectKind = BasicObjectKind,
> = {
  /** Which ones to register. All of them by default. */
  include?: readonly Kind[]
}

/**
 * Registers factories for the basics, so people can add them from Studio's
 * outline:
 *
 * - `Point`: an empty `Object3D` with a position and rotation. It draws
 *   nothing; use it to mark a place, such as what a camera looks at.
 * - `Light`: a `PointLight`.
 * - `Mesh`: a mesh with a `shape` prop and a material of its own.
 * - `Path`: a path (`types.path()`) for an animation clip to move a camera or
 *   another object along. Backstage Lite can't play one, so leave it out there.
 *
 * For anything else, use {@link addObjectFactory}.
 *
 * @param parent - What the objects are added to, usually the scene
 * @param sheet - Backstage sheet that owns them
 * @returns The registered factories by name
 *
 * @example
 * ```ts
 * const {Point} = addObjectFactories(scene, sheet)
 * Point.onChange((points) => {})
 * ```
 */
export function addObjectFactories<
  Kind extends BasicObjectKind = BasicObjectKind,
>(
  parent: Object3D,
  sheet: ISheet,
  options: AddObjectFactoriesOptions<Kind> = {},
): Record<Kind, ISheetFactory> {
  const register: Record<BasicObjectKind, () => ISheetFactory> = {
    Point: () =>
      addObjectFactory(parent, sheet, 'Point', () => new Object3D(), {
        exclude: {transform: ['scale', 'visible']},
      }),
    Light: () =>
      addObjectFactory(
        parent,
        sheet,
        'Light',
        () => {
          const light = new PointLight('#ffffff', 10)
          // Not inside whatever is at the origin.
          light.position.set(0, 2, 2)
          return light
        },
        {onRemove: (light) => light.dispose()},
      ),
    Mesh: () => addMeshFactory(parent, sheet),
    Path: () =>
      sheet.factory('Path', ({key, sheet: ownSheet}) => {
        ownSheet.object(key, {path: types.path({points: NEW_PATH})})
      }),
  }
  const kinds = options.include ?? (Object.keys(register) as Kind[])
  return Object.fromEntries(
    kinds.map((kind) => [kind, register[kind]()]),
  ) as Record<Kind, ISheetFactory>
}

function addMeshFactory(parent: Object3D, sheet: ISheet): ISheetFactory {
  const labels = Object.fromEntries(Object.keys(SHAPES).map((s) => [s, s]))
  return addObjectFactory(
    parent,
    sheet,
    'Mesh',
    () => {
      const mesh = new Mesh<BufferGeometry, MeshStandardMaterial>(
        SHAPES.Box(),
        new MeshStandardMaterial({color: '#cccccc', roughness: 0.5}),
      )
      mesh.castShadow = true
      mesh.receiveShadow = true
      return mesh
    },
    {
      additionalConfig: {
        shape: types.stringLiteral('Box', labels, {as: 'menu'}),
      },
      onAdd(mesh, sheetObject) {
        let current = 'Box'
        // It stops by itself when the object goes.
        sheetObject.onValuesChange(({shape}) => {
          if (shape === current || !(shape in SHAPES)) return
          current = shape
          mesh.geometry.dispose()
          mesh.geometry = SHAPES[shape]()
        })
      },
      onRemove(mesh) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      },
    },
  )
}
