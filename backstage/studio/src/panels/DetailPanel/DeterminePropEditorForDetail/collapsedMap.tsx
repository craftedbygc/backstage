import {Atom} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import type {PropGroup} from '@unseenco/backstage/propTypes'

/** Which compounds and groups of them are collapsed, by the compound's pointer. */
class CollapsedProps {
  private readonly _compounds = new WeakMap<Pointer<{}>, Atom<boolean>>()
  /** By the group's label. */
  private readonly _groups = new WeakMap<
    Pointer<{}>,
    Map<string, Atom<boolean>>
  >()

  ofCompound(compound: Pointer<{}>, initial: boolean): Atom<boolean> {
    let atom = this._compounds.get(compound)
    if (!atom) {
      atom = new Atom(initial)
      this._compounds.set(compound, atom)
    }
    return atom
  }

  /** A group of the compound's props (`groups` in its options). */
  ofGroup(compound: Pointer<{}>, group: PropGroup): Atom<boolean> {
    let atoms = this._groups.get(compound)
    if (!atoms) {
      atoms = new Map()
      this._groups.set(compound, atoms)
    }
    let atom = atoms.get(group.label)
    if (!atom) {
      atom = new Atom<boolean>(group.collapsed === true)
      atoms.set(group.label, atom)
    }
    return atom
  }
}

export type {CollapsedProps}
export const collapsedInObject = new CollapsedProps()
/** In "Shared props", which goes by the pointers of the first object. */
export const collapsedInCommon = new CollapsedProps()
