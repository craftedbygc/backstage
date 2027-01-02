import projectsSingleton from './projects/projectsSingleton'
import type {OnDiskState} from './projects/store/storeTypes'
import type {IProject, IProjectConfig} from './projects/BackstageProject'
import BackstageProject from './projects/BackstageProject'
import globals from '@unseenco/backstage-shared/globals'
import * as types from './propTypes'
import {InvalidArgumentError} from '@unseenco/backstage-shared/utils/errors'
import {validateName} from '@unseenco/backstage-shared/utils/sanitizers'
import userReadableTypeOfValue from '@unseenco/backstage-shared/utils/userReadableTypeOfValue'
import deepEqual from 'fast-deep-equal'
import type {PointerType, Prism} from '@unseenco/backstage/dataverse'
import {getPointerParts, isPointer} from '@unseenco/backstage/dataverse'
import {isPrism, pointerToPrism} from '@unseenco/backstage/dataverse'
import type {
  $IntentionalAny,
  VoidFn,
} from '@unseenco/backstage-shared/utils/types'
import type {ProjectId} from '@unseenco/backstage-shared/utils/ids'
import {_coreLogger} from './_coreLogger'
import {getCoreTicker} from './coreTicker'
import type {IRafDriver} from './rafDrivers'
import {privateAPI} from './privateAPIs'
import OwnedListeners from './utils/OwnedListeners'
export {notify} from '@unseenco/backstage-shared/notify'
/**
 * Prop type factories (`number`, `rgba`, `compound`, etc.) for {@link ISheet.object} definitions.
 * (api-extractor does not attach this comment to the synthesized `types` namespace node.)
 */
export {types}
export {createRafDriver} from './rafDrivers'
export type {IRafDriver} from './rafDrivers'
export {setCoreRafDriver} from './coreTicker'
export {isPreviewWindow, isRemoteEditorWindow} from './internal/remoteEditor'
/**
 * Returns a project of the given id, or creates one if it doesn't already exist.
 *
 * @remarks
 * If \@unseenco/backstage/studio is also loaded, then the state of the project will be managed by the studio.
 *
 * [Learn more about exporting](https://backstage.unseen.co/docs/guide/build/projects#state)
 *
 * @example
 * Usage:
 * ```ts
 * import {getProject} from '@unseenco/backstage'
 * const config = {} // the config can be empty when starting a new project
 * const project = getProject("a-unique-id", config)
 * ```
 *
 * @example
 * Usage with an explicit state:
 * ```ts
 * import {getProject} from '@unseenco/backstage'
 * import state from './saved-state.json'
 * const config = {state} // here the config contains our saved state
 * const project = getProject("a-unique-id", config)
 * ```
 */
export function getProject(id: string, config: IProjectConfig = {}): IProject {
  const existingProject = projectsSingleton.get(id as ProjectId)
  if (existingProject) {
    if (process.env.NODE_ENV !== 'production') {
      if (!deepEqual(config, existingProject.config)) {
        throw new Error(
          `You seem to have called Backstage.getProject("${id}", config) twice, with different config objects. ` +
            `This is disallowed because changing the config of a project on the fly can lead to hard-to-debug issues.\n\n` +
            `You can fix this by either calling Backstage.getProject() once per projectId,` +
            ` or calling it multiple times but with the exact same config.`,
        )
      }
    }
    return existingProject.publicApi
  }

  const rootLogger = _coreLogger()
  const plogger = rootLogger.named('Project', id)

  if (process.env.NODE_ENV !== 'production') {
    validateName(id, 'projectName in Backstage.getProject(projectName)', true)
    validateProjectIdOrThrow(id)
    plogger._debug('validated projectName', {projectName: id})
  }

  if (config.state) {
    if (process.env.NODE_ENV !== 'production') {
      shallowValidateOnDiskState(id as ProjectId, config.state)
      plogger._debug('shallow validated config.state on disk')
    } else {
      deepValidateOnDiskState(id as ProjectId, config.state)
      plogger._debug('deep validated config.state on disk')
    }
  } else {
    plogger._debug('no config.state')
  }

  if (process.env.NODE_ENV !== 'production') {
    validateProjectNumberPrecisionOrThrow(config.numberPrecision)
  }

  return new BackstageProject(id, config)
}

/**
 * Lightweight validator that only makes sure the state's definitionVersion is correct.
 * Does not do a thorough validation of the state.
 */
const shallowValidateOnDiskState = (projectId: ProjectId, s: OnDiskState) => {
  if (
    Array.isArray(s) ||
    s == null ||
    s.definitionVersion !== globals.currentProjectStateDefinitionVersion
  ) {
    throw new InvalidArgumentError(
      `Error validating conf.state in Backstage.getProject(${JSON.stringify(
        projectId,
      )}, conf). The state seems to be formatted in a way that is unreadable to Backstage.js. Read more at https://backstage.unseen.co/docs/guide/build/projects#state`,
    )
  }
}

const deepValidateOnDiskState = (projectId: ProjectId, s: OnDiskState) => {
  shallowValidateOnDiskState(projectId, s)
  // @TODO do a deep validation here
}

const validateProjectNumberPrecisionOrThrow = (
  numberPrecision: number | undefined,
) => {
  if (numberPrecision === undefined) return
  if (
    typeof numberPrecision !== 'number' ||
    !isFinite(numberPrecision) ||
    numberPrecision < 0 ||
    Math.floor(numberPrecision) !== numberPrecision
  ) {
    throw new InvalidArgumentError(
      `Argument config.numberPrecision in Backstage.getProject(projectId, config) must be a non-negative integer. ${userReadableTypeOfValue(
        numberPrecision,
      )} given.`,
    )
  }
}

const validateProjectIdOrThrow = (value: string) => {
  if (typeof value !== 'string') {
    throw new InvalidArgumentError(
      `Argument 'projectId' in \`Backstage.getProject(projectId, ...)\` must be a string. Instead, it was ${userReadableTypeOfValue(
        value,
      )}.`,
    )
  }

  const idTrimmed = value.trim()
  if (idTrimmed.length !== value.length) {
    throw new InvalidArgumentError(
      `Argument 'projectId' in \`Backstage.getProject("${value}", ...)\` should not have surrounding whitespace.`,
    )
  }

  if (idTrimmed.length < 3) {
    throw new InvalidArgumentError(
      `Argument 'projectId' in \`Backstage.getProject("${value}", ...)\` should be at least 3 characters long.`,
    )
  }
}

/**
 * Calls `callback` every time the pointed value of `pointer` changes.
 *
 * A listener on the props of an object ends when the object is removed from its sheet, and one on a sequence when its
 * sheet is unloaded. One on a prism lasts until you unsubscribe.
 *
 * @param pointer - A Pointer (like `object.props.x`)
 * @param callback - The callback is called every time the value of pointer changes
 * @param rafDriver - (optional) The `rafDriver` to use. Learn how to use `rafDriver`s [from the docs](https://backstage.unseen.co/docs/guide/build/advanced#rafdrivers).
 * @returns An unsubscribe function
 *
 * @example
 * Usage:
 * ```ts
 * import {getProject, onChange} from '@unseenco/backstage'
 *
 * const obj = getProject("A project").sheet("Scene").object("Box", {position: {x: 0}})
 *
 * const usubscribe = onChange(obj.props.position.x, (x) => {
 *   console.log('position.x changed to:', x)
 * })
 *
 * setTimeout(usubscribe, 10000) // stop listening to changes after 10 seconds
 * ```
 */
export function onChange<
  P extends PointerType<$IntentionalAny> | Prism<$IntentionalAny>,
>(
  pointer: P,
  callback: (
    value: P extends PointerType<infer T>
      ? T
      : P extends Prism<infer T>
        ? T
        : unknown,
  ) => void,
  rafDriver?: IRafDriver,
): VoidFn {
  const ticker = rafDriver ? privateAPI(rafDriver).ticker : getCoreTicker()

  if (isPointer(pointer)) {
    const pr = pointerToPrism(pointer)
    const subscribe = () =>
      pr.onChange(ticker, callback as $IntentionalAny, true)
    const {listeners} = getPointerParts(pointer).root as {listeners?: unknown}
    return listeners instanceof OwnedListeners
      ? listeners.add(subscribe)
      : subscribe()
  } else if (isPrism(pointer)) {
    return pointer.onChange(ticker, callback as $IntentionalAny, true)
  } else {
    throw new Error(
      `Called onChange(p) where p is neither a pointer nor a prism.`,
    )
  }
}

/**
 * Takes a Pointer and returns the value it points to.
 *
 * @param pointer - A pointer (like `object.props.x`)
 * @returns The value the pointer points to
 *
 * @example
 *
 * Usage
 * ```ts
 * import {val, getProject} from '@unseenco/backstage'
 *
 * const obj = getProject("A project").sheet("Scene").object("Box", {position: {x: 0}})
 *
 * console.log(val(obj.props.position.x)) // logs the value of obj.props.x
 * ```
 */
export function val<T>(pointer: PointerType<T>): T {
  if (isPointer(pointer)) {
    return pointerToPrism(pointer).getValue() as $IntentionalAny
  } else {
    throw new Error(`Called val(p) where p is not a pointer.`)
  }
}

/**
 * @internal Used by extension packages (`@unseenco/backstage/gsap`, etc.). Not part of the
 * public API; exported only so published subpath `./privateAPIs` shares the main bundle singleton.
 */
export {
  privateAPI,
  setPrivateAPI,
  getBackstageCoreRafDriver,
  peekBackstageCoreRafDriver,
} from './privateAPIs'
export {sampleGradient} from '@unseenco/backstage-shared/gradients/gradient'
export type {
  Gradient,
  GradientInput,
  GradientStop,
} from '@unseenco/backstage-shared/gradients/gradient'
export type {
  PathInput,
  PathLookEase,
  PathLookKey,
  PathLookTarget,
  PathPoint,
  PathValue,
} from '@unseenco/backstage-shared/paths/pathValue'
