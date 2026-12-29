import type {PropTypeConfig_AllSimples} from '@unseenco/backstage/propTypes'
import {Atom, val} from '@unseenco/backstage/dataverse'
import type {IExtension} from '@unseenco/backstage/studio/BackstageStudio'
import getStudio from '@unseenco/backstage/studio/getStudio'
import type {PropEditorDefinition} from './propEditorDefinition'

type Extensions = {[extensionId in string]?: IExtension}

/** Throws if one of them is malformed, or another extension has its type. */
export function validatePropEditors(
  extension: IExtension,
  registered: Extensions,
): void {
  const seen = new Set<string>()
  for (const {type, mount, layout} of extension.propEditors ?? []) {
    if (typeof type !== 'string' || type.length < 3) {
      throw new Error(
        `propEditor.type should be the name given to types.custom(), a string with 3 or more characters`,
      )
    }
    if (typeof mount !== 'function') {
      throw new Error(`The prop editor "${type}" needs a mount() function`)
    }
    if (layout !== undefined && layout !== 'row' && layout !== 'block') {
      throw new Error(
        `layout of the prop editor "${type}" must be 'row' or 'block'`,
      )
    }
    const other = Object.values(registered).find(
      (ext) =>
        ext!.id !== extension.id &&
        ext!.propEditors?.some((editor) => editor.type === type),
    )
    if (other || seen.has(type)) {
      throw new Error(
        `A prop editor for "${type}" already exists and is supplied by extension "${
          (other ?? extension).id
        }"`,
      )
    }
    seen.add(type)
  }
}

/** Definitions that threw. Their props go back to the control without them. */
const failed = new Atom<readonly PropEditorDefinition[]>([])

export function markPropEditorAsFailed(
  definition: PropEditorDefinition,
  error: unknown,
): void {
  console.error(`The prop editor for "${definition.type}" failed.`, error)
  failed.set([...failed.get(), definition])
}

/** The registered editor of a custom prop type. Reactive. */
export function getPropEditorOf(
  conf: PropTypeConfig_AllSimples,
): PropEditorDefinition | undefined {
  if (!conf.custom) return undefined
  const {name} = conf.custom
  const extensions = val(getStudio().atomP.ephemeral.extensions.byId)
  for (const extension of Object.values(extensions)) {
    const found = extension!.propEditors?.find(({type}) => type === name)
    if (found) return val(failed.pointer).includes(found) ? undefined : found
  }
  return undefined
}
