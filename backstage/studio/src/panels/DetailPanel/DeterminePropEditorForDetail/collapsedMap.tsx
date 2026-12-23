import {Atom} from '@unseenco/backstage/dataverse'
import type {Pointer} from '@unseenco/backstage/dataverse'
import type {PropGroup} from '@unseenco/backstage/propTypes'

export const collapsedMap = new WeakMap<Pointer<{}>, Atom<boolean>>()

/** By the compound the groups belong to, then by the group's label. */
const collapsedGroups = new WeakMap<Pointer<{}>, Map<string, Atom<boolean>>>()

/** Whether a group of a compound's props (`groups` in its options) is collapsed. */
export function getGroupCollapsedAtom(
  compound: Pointer<{}>,
  group: PropGroup,
): Atom<boolean> {
  let atoms = collapsedGroups.get(compound)
  if (!atoms) {
    atoms = new Map()
    collapsedGroups.set(compound, atoms)
  }
  let atom = atoms.get(group.label)
  if (!atom) {
    atom = new Atom<boolean>(group.collapsed === true)
    atoms.set(group.label, atom)
  }
  return atom
}
