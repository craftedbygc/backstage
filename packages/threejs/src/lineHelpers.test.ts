import {
  BufferGeometry,
  CatmullRomCurve3,
  EllipseCurve,
  GridHelper,
  Group,
  Line,
  LineLoop,
  LineSegments,
  Scene,
  Vector3,
} from 'three'
import {SceneLineHelperManager, collectLineSources} from './lineHelpers'

const line = () =>
  new Line(
    new BufferGeometry().setFromPoints([new Vector3(), new Vector3(1, 0, 0)]),
  )

describe('collectLineSources', () => {
  it('collects lines, loops and segments but not helpers', () => {
    const scene = new Scene()
    const a = line()
    const b = new LineLoop(new BufferGeometry())
    const c = new LineSegments(new BufferGeometry())
    scene.add(a, b, c, new GridHelper())
    const found = collectLineSources(scene).map((s) =>
      s.type === 'line' ? s.line : null,
    )
    expect(found).toEqual([a, b, c])
  })

  it('skips everything under backstageIgnore', () => {
    const scene = new Scene()
    const group = new Group()
    group.userData.backstageIgnore = true
    group.add(line())
    scene.add(group)
    expect(collectLineSources(scene)).toHaveLength(0)
  })

  it('accepts any 3D curve in userData, not 2D curves', () => {
    const scene = new Scene()
    const holder = new Group()
    holder.userData.path = new CatmullRomCurve3([
      new Vector3(),
      new Vector3(1, 1, 0),
      new Vector3(2, 0, 0),
    ])
    holder.userData.flat = new EllipseCurve()
    holder.userData.other = {foo: 1}
    scene.add(holder)
    const sources = collectLineSources(scene)
    expect(sources).toHaveLength(1)
    expect(sources[0].type).toBe('curve')
  })
})

describe('SceneLineHelperManager', () => {
  it('keeps helper copies on their source and shares geometry', () => {
    const scene = new Scene()
    const source = line()
    scene.add(source)
    const manager = new SceneLineHelperManager(scene)
    manager.rebuild()
    manager.setVisible(true)

    const helper = scene.children.find((child) => child !== source) as Line
    expect(helper.geometry).toBe(source.geometry)
    expect(helper.visible).toBe(true)

    source.position.set(3, 2, 1)
    manager.update()
    expect(helper.position.toArray()).toEqual([3, 2, 1])

    manager.dispose()
    expect(scene.children).toEqual([source])
  })

  it('does not collect its own helpers on rebuild', () => {
    const scene = new Scene()
    scene.add(line())
    const manager = new SceneLineHelperManager(scene)
    manager.rebuild()
    manager.rebuild()
    expect(scene.children).toHaveLength(2)
  })
})
