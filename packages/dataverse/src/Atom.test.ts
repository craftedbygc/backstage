import {Atom, pointerToPrism} from '@unseenco/backstage/dataverse'

describe(`Atom`, () => {
  test('releases the internal scopes of paths that are no longer observed', () => {
    const atom = new Atom({a: {b: {c: 1}}})
    const rootScope = (atom as any)._rootScope

    const untap1 = pointerToPrism(atom.pointer.a.b.c).keepHot()
    const untap2 = pointerToPrism(atom.pointer.a).keepHot()
    expect(rootScope.children.get('a').children.size).toBe(1)
    untap1()
    expect(rootScope.children.get('a').children.size).toBe(0)
    untap2()
    expect(rootScope.children.size).toBe(0)

    // and observing the same path again still works
    const c = pointerToPrism(atom.pointer.a.b.c)
    const untap3 = c.keepHot()
    atom.setByPointer((p) => p.a.b.c, 2)
    expect(c.getValue()).toBe(2)
    untap3()
  })
})
