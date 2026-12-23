/** Category map of prop paths to exclude from auto-add helpers. */
export type ExcludeConfig = {
  /** Transform prop keys to exclude from auto-registration. */
  transform?: readonly string[]
  /** Material prop keys to exclude from auto-registration. */
  material?: readonly string[]
  /** Shader uniform names to exclude from auto-registration. */
  uniforms?: readonly string[]
  /** Keys of the `light` compound (`intensity`, `shadow`, …). */
  light?: readonly string[]
  /** Keys of the `scene` compound (`background`, `fog`, …). */
  scene?: readonly string[]
  /** Keys of the `rendering` compound (`castShadow`, `receiveShadow`, `renderOrder`). */
  rendering?: readonly string[]
  /** Names of morph targets. */
  morphs?: readonly string[]
}

/**
 * A flat list applies to every category. As an `include` list, a flat list
 * only filters material props and uniforms: pass `{light: [...]}` to filter one
 * of the newer categories.
 */
export type ExcludeInput = readonly string[] | ExcludeConfig

/** Same shape as {@link ExcludeInput}; paths are expanded when passed to `sheet.object()`. */
export type PropPathInput = ExcludeInput

/**
 * Shares an object's values with every object that has the same shared key, on
 * any sheet: a change to one shows on all of them. `true` shares under the
 * object's own key, a string under that key. Only static values are shared.
 *
 * `local` lists what stays per sheet: `['transform']` for a whole category,
 * `['position']` or `['material.color']` for one prop.
 */
export type SharedOption =
  boolean | string | {key?: string; local?: PropPathInput}

/** Default options merged into each {@link autoAddObject} call from {@link configureBackstageThreejs}. */
export type AutoAddObjectDefaults = {
  exclude?: ExcludeInput
  include?: ExcludeInput
  trackMaterial?: boolean
  textureTransforms?: boolean
  transient?: PropPathInput
  static?: PropPathInput
}

/** Project-wide defaults for {@link autoAddObject} via {@link configureBackstageThreejs}. */
export type BackstageThreejsConfig = {
  autoAddObject?: AutoAddObjectDefaults
  /**
   * Where a material's props go when {@link autoAddObject} registers a mesh.
   *
   * - `'embedded'` (default): on the mesh, until a second mesh uses the same
   *   material. Then they move to `Shared Materials / <name>`, and values saved
   *   under the mesh no longer apply.
   * - `'separate'`: a named material always has its own object there, so using it
   *   on another mesh later changes nothing. An existing project needs its
   *   saved values moved once, with `moveMaterialState()`.
   */
  materials?: 'embedded' | 'separate'
}

type ResolvedExcludeConfig = {
  transform: string[]
  material: string[]
  uniforms: string[]
  light: string[]
  scene: string[]
  rendering: string[]
  morphs: string[]
}

const CATEGORIES = [
  'transform',
  'material',
  'uniforms',
  'light',
  'scene',
  'rendering',
  'morphs',
] as const

type Category = (typeof CATEGORIES)[number]

let activeConfig: BackstageThreejsConfig = {}

function dedupe(values: string[]): string[] {
  return [...new Set(values)]
}

function mergeInputs(
  inputs: (ExcludeInput | undefined)[],
  flatCategories: readonly Category[],
): ResolvedExcludeConfig {
  const result: ResolvedExcludeConfig = {
    transform: [],
    material: [],
    uniforms: [],
    light: [],
    scene: [],
    rendering: [],
    morphs: [],
  }

  for (const input of inputs) {
    if (!input) continue

    if (Array.isArray(input)) {
      for (const category of flatCategories) {
        result[category].push(...input)
      }
      continue
    }

    const config = input as ExcludeConfig
    for (const category of CATEGORIES) {
      const list = config[category]
      if (list) result[category].push(...list)
    }
  }

  return {
    transform: dedupe(result.transform),
    material: dedupe(result.material),
    uniforms: dedupe(result.uniforms),
    light: dedupe(result.light),
    scene: dedupe(result.scene),
    rendering: dedupe(result.rendering),
    morphs: dedupe(result.morphs),
  }
}

/**
 * Merges exclude inputs into per-category path lists for auto-add helpers.
 *
 * @param inputs - Flat lists and/or category objects; later inputs append to earlier ones
 * @returns Resolved exclusion lists for every category
 */
export function mergeExcludeInput(
  ...inputs: (ExcludeInput | undefined)[]
): ResolvedExcludeConfig {
  return mergeInputs(inputs, CATEGORIES)
}

/**
 * Like {@link mergeExcludeInput}, but a flat list only reaches transform,
 * material and uniforms.
 */
export function mergeIncludeInput(
  ...inputs: (ExcludeInput | undefined)[]
): ResolvedExcludeConfig {
  return mergeInputs(inputs, ['transform', 'material', 'uniforms'])
}

export function getBackstageThreejsConfig(): BackstageThreejsConfig {
  return activeConfig
}

export function setBackstageThreejsConfig(
  config: BackstageThreejsConfig,
): void {
  activeConfig = config
}

/** Clears project-wide `@unseenco/backstage/threejs` configuration back to defaults. */
export function resetBackstageThreejsConfig(): void {
  activeConfig = {}
}

/**
 * Sets project-wide defaults for `@unseenco/backstage/threejs` auto-add helpers.
 *
 * @param config - Configuration to apply until {@link resetBackstageThreejsConfig} or `reset()` from the return value
 * @returns Object with `reset()` restoring the previous config
 */
export function configureBackstageThreejs(config: BackstageThreejsConfig): {
  reset: () => void
} {
  const previousConfig = activeConfig
  activeConfig = config

  return {
    reset() {
      activeConfig = previousConfig
    },
  }
}

export function resolveAutoAddObjectOptions(
  options: {
    exclude?: ExcludeInput
    include?: ExcludeInput
    trackMaterial?: boolean
    textureTransforms?: boolean
  } = {},
): {
  exclude: ResolvedExcludeConfig
  include: ResolvedExcludeConfig
  trackMaterial?: boolean
  textureTransforms: boolean
} {
  const defaults = activeConfig.autoAddObject ?? {}

  return {
    exclude: mergeExcludeInput(defaults.exclude, options.exclude),
    include: mergeIncludeInput(defaults.include, options.include),
    trackMaterial: options.trackMaterial ?? defaults.trackMaterial,
    textureTransforms:
      options.textureTransforms ?? defaults.textureTransforms ?? false,
  }
}
