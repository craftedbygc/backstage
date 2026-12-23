import type {
  IProject,
  ISheet,
  ISheetObject,
  UnknownShorthandCompoundProps,
} from '@unseenco/backstage'
import {Atom, val} from '@unseenco/backstage/dataverse'
import * as globalVariableNames from '@unseenco/backstage-shared/globalVariableNames'
import {
  isSheetObjectPublicAPI,
  isSheetPublicAPI,
} from '@unseenco/backstage-shared/instanceTypes'
import {escapeNotificationText} from '@unseenco/backstage-shared/notify'
import {isRemoteEditorWindow} from '@unseenco/backstage-shared/remoteEditorWindow'
import {isSheetPropsObjectKey} from '@unseenco/backstage-shared/utils/sheetProps'
import type {VoidFn} from '@unseenco/backstage-shared/utils/types'
import type SheetObject from '@unseenco/backstage/sheetObjects/SheetObject'
import type Sheet from '@unseenco/backstage/sheets/Sheet'
import type {IStudio} from '@unseenco/backstage/studio/BackstageStudio'
import type StudioBundle from '@unseenco/backstage/studio/StudioBundle'
import getStudio from '@unseenco/backstage/studio/getStudio'
import {notificationsStore} from '@unseenco/backstage/studio/notificationsStore'
import {getSheetPropsObject} from '@unseenco/backstage/studio/selectors'

/** What a sheet's details buttons are given. */
export interface SheetDetailsButtonContext {
  /** The sheet whose Details are showing, or the object's sheet. */
  sheet: ISheet
  project: IProject
  /** For undoable edits (`studio.transaction`), the selection, panes, etc. */
  studio: IStudio
}

/** What an object's details buttons are given. */
export interface DetailsButtonContext<
  Props extends UnknownShorthandCompoundProps = any,
> extends SheetDetailsButtonContext {
  /** The object whose Details are showing. */
  object: ISheetObject<Props>
}

/** A button at the bottom of the Details pane. */
export interface DetailsButton<Context = DetailsButtonContext> {
  /**
   * The button's text. It also identifies the button: another one with the
   * same label on the same object replaces it.
   */
  label: string
  /** Optional tooltip. */
  title?: string
  /** Optional icon before the label, as SVG source. */
  svgSource?: string
  /** Greys the button out. */
  disabled?: boolean
  /**
   * Runs on click. If it returns a promise, the button is disabled until the
   * promise settles. Errors are shown as a Studio notification.
   */
  onClick: (context: Context) => unknown
  /**
   * In the remote editor window, run `onClick` in the page's own window
   * instead of the editor's. Use it for effects that aren't Backstage values,
   * such as starting a tween or resetting a simulation. Don't edit values in
   * it: edits only sync from the editor to the page. The page's button is
   * found by its label, so the label must be the same in both windows.
   */
  runInPage?: boolean
}

/**
 * A list of buttons, or a function that returns one. The function runs again
 * when a Backstage value it read changes, and after one of its buttons ran.
 */
export type DetailsButtons<Context = DetailsButtonContext> =
  | ReadonlyArray<DetailsButton<Context>>
  | ((context: Context) => ReadonlyArray<DetailsButton<Context>>)

type Matcher = (object: ISheetObject<any>) => boolean
type AnyContext = SheetDetailsButtonContext & {object?: ISheetObject<any>}
type Registration = {order: number; buttons: DetailsButtons<any>}

export type ResolvedDetailsButton = {
  /** Stays the same when a function gives the button another label. */
  id: string
  button: DetailsButton<any>
  context: AnyContext
}

/** Weak, so buttons go away with a detached object nobody holds on to. */
const byTarget = new WeakMap<object, Set<Registration>>()
const byMatcher = new Map<Registration, Matcher>()
let nextOrder = 0

/** Bumped to resolve the buttons on screen again. */
const revision = new Atom(0)
const refresh = () => revision.set(revision.get() + 1)

export function addDetailsButtons(
  target: ISheetObject<any> | ISheet | Matcher,
  buttons: DetailsButtons<any>,
): VoidFn {
  if (typeof buttons !== 'function') assertButtons(buttons)

  const registration: Registration = {order: nextOrder++, buttons}
  let remove: VoidFn
  if (typeof target === 'function') {
    byMatcher.set(registration, target)
    remove = () => void byMatcher.delete(registration)
  } else if (isSheetObjectPublicAPI(target) || isSheetPublicAPI(target)) {
    const registrations = byTarget.get(target) ?? new Set()
    byTarget.set(target, registrations.add(registration))
    remove = () => void registrations.delete(registration)
  } else {
    throw new Error(
      `The first argument of studio.addDetailsButtons() must be a sheet object, a sheet, or a function that takes a sheet object and returns a boolean.`,
    )
  }
  refresh()

  return () => {
    remove()
    refresh()
  }
}

function assertButtons(buttons: unknown): void {
  if (!Array.isArray(buttons)) {
    throw new Error(
      `studio.addDetailsButtons() needs an array of buttons, or a function that returns one.`,
    )
  }
  for (const button of buttons) {
    if (
      typeof button?.label !== 'string' ||
      button.label === '' ||
      typeof button.onClick !== 'function'
    ) {
      throw new Error(
        `Each button in studio.addDetailsButtons() needs a \`label\` string and an \`onClick\` function.`,
      )
    }
  }
}

/** Whether a sheet has buttons of its own, so Details shows without props. */
export function sheetHasDetailsButtons(sheet: Sheet): boolean {
  val(revision.pointer)
  return (byTarget.get(sheet.publicApi)?.size ?? 0) > 0
}

const reportedErrors = new WeakMap<Registration, string>()

/**
 * The buttons for an object's Details, or for its sheet's when there's no
 * `object`. Reactive inside a prism. A registration that throws is left out
 * and its error passed to `onError`, once per message.
 */
export function resolveDetailsButtons(
  sheet: Sheet,
  object: SheetObject | undefined,
  onError: (error: unknown) => void,
): ResolvedDetailsButton[] {
  val(revision.pointer)

  const sheetContext: AnyContext = {
    sheet: sheet.publicApi,
    project: sheet.project.publicApi,
    studio: getStudio().publicApi,
  }
  const found: Array<{registration: Registration; context: AnyContext}> = []
  const attempt = (registration: Registration, fn: VoidFn) => {
    try {
      fn()
    } catch (error) {
      const message = errorMessage(error)
      if (reportedErrors.get(registration) === message) return
      reportedErrors.set(registration, message)
      onError(error)
    }
  }
  const collect = (target: ISheetObject<any> | ISheet, context: AnyContext) => {
    byTarget
      .get(target)
      ?.forEach((registration) => found.push({registration, context}))
  }

  if (object) {
    const context = {...sheetContext, object: object.publicApi}
    collect(object.publicApi, context)
    byMatcher.forEach((matches, registration) =>
      attempt(registration, () => {
        if (matches(object.publicApi)) found.push({registration, context})
      }),
    )
  } else {
    collect(sheet.publicApi, sheetContext)
    const sheetProps = getSheetPropsObject(sheet)?.publicApi
    if (sheetProps) collect(sheetProps, {...sheetContext, object: sheetProps})
  }

  const byLabel = new Map<string, ResolvedDetailsButton>()
  found.sort((a, b) => a.registration.order - b.registration.order)
  for (const {registration, context} of found) {
    attempt(registration, () => {
      let {buttons} = registration
      if (typeof buttons === 'function') {
        buttons = buttons(context)
        assertButtons(buttons)
      }
      buttons.forEach((button, i) =>
        byLabel.set(button.label, {
          id: `${registration.order}:${i}`,
          button,
          context,
        }),
      )
      reportedErrors.delete(registration)
    })
  }
  return [...byLabel.values()]
}

//region Running
const running = new WeakMap<object, Set<string>>()

const runningKey = ({object, sheet}: AnyContext) => object ?? sheet

/** Whether the promise a button returned is still pending. */
export function isDetailsButtonRunning({
  id,
  context,
}: ResolvedDetailsButton): boolean {
  val(revision.pointer)
  return running.get(runningKey(context))?.has(id) ?? false
}

/** Runs a button's `onClick`. Its errors end up in a notification. */
export function runDetailsButton(resolved: ResolvedDetailsButton): void {
  const {id, button, context} = resolved
  if (button.disabled || isDetailsButtonRunning(resolved)) return

  const fail = (error: unknown) =>
    reportDetailsButtonError(`“${button.label}” failed`, error)

  try {
    const page = button.runInPage ? getPageStudioBundle() : undefined
    const result = page
      ? page.runDetailsButton(addressOf(context), button.label)
      : button.onClick(context)

    if (isThenable(result)) {
      const ids = running.get(runningKey(context)) ?? new Set()
      running.set(runningKey(context), ids.add(id))
      void Promise.resolve(result)
        .catch(fail)
        .then(() => {
          ids.delete(id)
          refresh()
        })
    }
  } catch (error) {
    fail(error)
  }
  refresh()
}

export function reportDetailsButtonError(title: string, error: unknown): void {
  console.error(error)
  notificationsStore.add({
    type: 'error',
    title,
    message: `<pre>${escapeNotificationText(
      errorMessage(error),
    )}</pre>\n\nSee **console** for details.`,
    docs: [],
  })
}

/** Not `instanceof Error`: the error may come from the page's window. */
function errorMessage(error: unknown): string {
  const message = (error as {message?: unknown} | undefined)?.message
  return typeof message === 'string' ? message : String(error)
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as {then?: unknown} | undefined)?.then === 'function'
}
//endregion

//region Remote editor window
/** Strings only, as it's read by another window. */
export type DetailsButtonAddress = {
  projectId: string
  sheetId: string
  sheetInstanceId: string
  /** Missing for a sheet's own Details. */
  objectKey?: string
}

function addressOf({sheet, object}: AnyContext): DetailsButtonAddress {
  const objectKey = object?.address.objectKey
  return {
    ...sheet.address,
    objectKey: isSheetPropsObjectKey(objectKey ?? '') ? undefined : objectKey,
  }
}

/**
 * In the remote editor window, Studio in the window that opened it. That
 * window is of the same origin and keeps its own copy of the page's code, so
 * the same buttons are registered there.
 */
function getPageStudioBundle(): StudioBundle | undefined {
  if (!isRemoteEditorWindow()) return undefined
  try {
    const page = window.opener
    if (!page || page.closed) return undefined
    return page[globalVariableNames.studioBundle]
  } catch {
    // The opener went to another origin.
    return undefined
  }
}

/** Runs one of this window's buttons for the remote editor window. */
export function runDetailsButtonForRemoteEditor(
  address: DetailsButtonAddress,
  label: string,
): unknown {
  const {projectId, sheetId, sheetInstanceId, objectKey} = address
  const project = val(getStudio().projectsP)[projectId as never]
  const sheet =
    project &&
    val(project.sheetTemplatesP)
      [sheetId]?.getInstances()
      .find((s) => s.address.sheetInstanceId === sheetInstanceId)
  const object =
    objectKey === undefined ? undefined : sheet?.getObject(objectKey as never)

  const resolved =
    sheet && (objectKey === undefined || object)
      ? resolveDetailsButtons(sheet, object, console.error).find(
          ({button}) => button.label === label,
        )
      : undefined
  if (!resolved) {
    throw new Error(`The page has no “${label}” button here.`)
  }
  return resolved.button.onClick(resolved.context)
}
//endregion
