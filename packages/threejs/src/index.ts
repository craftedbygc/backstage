/**
 * @packageDocumentation
 *
 * Runtime helpers for binding Three.js objects to Backstage.js sheets.
 * For Studio devtools (`buildExtension`), import from
 * `@unseenco/backstage/threejs/extension`.
 */

export {addObjectFactories, addObjectFactory} from './addObjectFactories'
export {autoAddObject} from './autoAddObject'
export {autoAddCamera} from './autoAddCamera'
export {autoAddMaterial} from './autoAddMaterial'
export {autoAddObjects} from './autoAddObjects'
export {autoAddRenderer} from './autoAddRenderer'
export {getMaterialTypeLabel, getObjectTypeLabel} from './objectTypes'
export {detachAutoAdded} from './detachAutoAdded'
export {autoAddUniforms} from './autoAddUniforms'
export {autoAddCameraSwitcher} from './autoAddCameraSwitcher'
export {moveMaterialState} from './moveMaterialState'
export {
  configureBackstageThreejs,
  mergeExcludeInput,
  resetBackstageThreejsConfig,
} from './config'
export {gradientTexture} from './gradientTexture'
export {hdrFile, loadHdr} from './hdrFile'
export {pathFromGLB} from './pathFromGLB'
export {parseUniformGui} from './parseUniformGui'
export {EXTENSION_ID} from './constants'

export type {
  AddObjectFactoriesOptions,
  AddObjectFactoryOptions,
  BasicObjectKind,
} from './addObjectFactories'
export type {GLTFLike, PathFromGLBOptions} from './pathFromGLB'
export type {AutoAddObjectOptions} from './autoAddObject'
export type {
  AutoAddObjectsOptions,
  AutoAddObjectsResult,
} from './autoAddObjects'
export type {AutoAddRendererOptions, RendererLike} from './autoAddRenderer'
export type {AutoAddUniformsOptions} from './autoAddUniforms'
export type * from './autoAddCameraSwitcher'
export type {UniformGuiMap, UniformLike, UniformMap} from './uniformProps'
export type {
  AutoAddCameraExcludeConfig,
  AutoAddCameraExcludeInput,
  AutoAddCameraOptions,
} from './autoAddCamera'
export type {
  AutoAddMaterialExcludeConfig,
  AutoAddMaterialExcludeInput,
  AutoAddMaterialOptions,
} from './autoAddMaterial'

export type {
  AutoAddObjectDefaults,
  ExcludeConfig,
  ExcludeInput,
  PropPathInput,
  SharedOption,
  BackstageThreejsConfig,
} from './config'

export type {
  ParsedUniformGuiOptions,
  UniformGuiOptions,
  UniformWithGui,
} from './parseUniformGui'
