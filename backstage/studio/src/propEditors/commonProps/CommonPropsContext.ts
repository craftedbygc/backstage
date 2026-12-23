import type {Pointer, Prism} from '@unseenco/backstage/dataverse'
import type {
  PropTypeConfig_AllSimples,
  PropTypeConfig_Compound,
} from '@unseenco/backstage/propTypes'
import type {
  $IntentionalAny,
  SerializablePrimitive,
} from '@unseenco/backstage-shared/utils/types'
import {createContext} from 'react'
import type {CompoundTools} from '@unseenco/backstage/studio/propEditors/useEditingToolsForCompoundProp'
import type {EditingTools} from '@unseenco/backstage/studio/propEditors/useEditingToolsForSimpleProp'

/** The editing tools of the props that several objects have in common. */
export interface CommonProps {
  /** Stands in for the object's name, e.g. "3 objects". */
  name: string
  /** `pointer` is that of any of the objects. */
  getSimpleTools<T extends SerializablePrimitive>(
    pointer: Pointer<T>,
    propConfig: PropTypeConfig_AllSimples,
  ): Prism<EditingTools<T>>
  getCompoundTools(
    pointer: Pointer<{}>,
    propConfig: PropTypeConfig_Compound<$IntentionalAny>,
  ): Prism<CompoundTools>
}

/**
 * Around the rows of "Shared props". They are the rows of an object, and in
 * here they edit the prop of every selected one.
 */
export const CommonPropsContext = createContext<CommonProps | null>(null)
