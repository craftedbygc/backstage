import {
  BufferGeometry,
  Line,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
} from 'three'
import type {Object3D, Scene, Vector3} from 'three'
import {
  excludeFromMaterialOverride,
  isHelperObject,
  markDevtoolsObject,
} from './debugObjects'

const CURVE_SAMPLE_COUNT = 64
const HELPER_LINE_COLOR = 0x44ddff

type AnyLine = Line | LineSegments | LineLoop

export type LineSource =
  | {type: 'curve'; points: Vector3[]; object: Object3D}
  | {type: 'line'; line: AnyLine}

type HelperEntry = {
  source: LineSource
  helper: AnyLine
}

type CurveLike = {
  getPoints(divisions?: number): unknown[]
  getPointAt(u: number): unknown
}

function isLine(object: Object3D): object is AnyLine {
  return (object as {isLine?: boolean}).isLine === true
}

/** Points of any 3D curve (duck-typed), or null for non-curves and 2D curves. */
export function getCurvePoints(value: unknown): Vector3[] | null {
  const curve = value as Partial<CurveLike> | null
  if (
    !curve ||
    typeof curve !== 'object' ||
    typeof curve.getPoints !== 'function' ||
    typeof curve.getPointAt !== 'function'
  ) {
    return null
  }
  try {
    const points = curve.getPoints(CURVE_SAMPLE_COUNT)
    if (
      !Array.isArray(points) ||
      points.length === 0 ||
      !(points[0] as {isVector3?: boolean})?.isVector3
    ) {
      return null
    }
    return points as Vector3[]
  } catch {
    return null
  }
}

/**
 * Lines and curves a user would want to see as "scene lines". Helpers
 * (grids, axes, light and camera helpers, devtools objects) and anything under
 * an object with `userData.backstageIgnore === true` are skipped.
 */
export function collectLineSources(scene: Object3D): LineSource[] {
  const sources: LineSource[] = []

  const visit = (object: Object3D) => {
    if (isHelperObject(object) || object.userData.backstageIgnore === true) {
      return
    }

    if (isLine(object)) {
      sources.push({type: 'line', line: object})
    } else {
      for (const value of Object.values(object.userData)) {
        const points = getCurvePoints(value)
        if (points) sources.push({type: 'curve', points, object})
      }
    }

    for (const child of object.children) visit(child)
  }
  visit(scene)

  return sources
}

function createHelperMaterial(): LineBasicMaterial {
  const material = new LineBasicMaterial({
    color: HELPER_LINE_COLOR,
    toneMapped: false,
  })
  return material
}

function prepareHelper<T extends AnyLine>(helper: T): T {
  helper.visible = false
  markDevtoolsObject(helper)
  excludeFromMaterialOverride(helper)
  return helper
}

function createHelperFromCurve(points: Vector3[], parent: Object3D): Line {
  const helper = prepareHelper(
    new Line(
      new BufferGeometry().setFromPoints(points),
      createHelperMaterial(),
    ),
  )
  parent.add(helper)
  return helper
}

function createHelperFromLine(source: AnyLine, scene: Object3D): AnyLine {
  // Shares the source geometry, so animated lines stay in sync and nothing is cloned.
  const flags = source as {isLineLoop?: boolean; isLineSegments?: boolean}
  const HelperLineClass = flags.isLineLoop
    ? LineLoop
    : flags.isLineSegments
      ? LineSegments
      : Line
  const helper = prepareHelper(
    new HelperLineClass(source.geometry, createHelperMaterial()),
  )
  ;(source.parent ?? scene).add(helper)
  copyLocalTransform(source, helper)
  return helper
}

function copyLocalTransform(source: Object3D, helper: Object3D): void {
  helper.position.copy(source.position)
  helper.quaternion.copy(source.quaternion)
  helper.scale.copy(source.scale)
  if (!source.matrixAutoUpdate) {
    source.matrix.decompose(helper.position, helper.quaternion, helper.scale)
  }
}

function disposeHelper(entry: HelperEntry): void {
  const {helper, source} = entry
  helper.parent?.remove(helper)
  // Line helpers share the source's geometry; only curve helpers own theirs.
  if (source.type === 'curve') helper.geometry.dispose()
  const materials = Array.isArray(helper.material)
    ? helper.material
    : [helper.material]
  for (const material of materials) material.dispose()
}

export class SceneLineHelperManager {
  private entries: HelperEntry[] = []
  private visible = false

  constructor(private readonly scene: Scene) {}

  rebuild(): void {
    this.disposeHelpers()
    this.entries = collectLineSources(this.scene).map((source) => ({
      source,
      helper:
        source.type === 'curve'
          ? createHelperFromCurve(source.points, source.object)
          : createHelperFromLine(source.line, this.scene),
    }))
    this.setVisible(this.visible)
  }

  hasHelpers(): boolean {
    return this.entries.length > 0
  }

  getHelpers(): Object3D[] {
    return this.entries.map(({helper}) => helper)
  }

  setVisible(visible: boolean): void {
    this.visible = visible
    for (const {helper} of this.entries) {
      helper.visible = visible
    }
  }

  /** Keep helper copies on their source lines while visible. */
  update(): void {
    if (!this.visible) return
    for (const {source, helper} of this.entries) {
      if (source.type === 'line') copyLocalTransform(source.line, helper)
    }
  }

  /** Drop every helper (used when the lines helper is off). */
  clear(): void {
    this.disposeHelpers()
  }

  dispose(): void {
    this.disposeHelpers()
  }

  private disposeHelpers(): void {
    for (const entry of this.entries) disposeHelper(entry)
    this.entries = []
  }
}
