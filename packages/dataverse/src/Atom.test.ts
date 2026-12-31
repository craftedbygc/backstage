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

  test('sets and deletes keys of a record, and tells what listens to them', () => {
    const atom = new Atom<Record<string, {x: number}>>({})
    const listen = (prism: {
      getValue(): unknown
      onStale(fn: () => void): () => void
    }) => {
      const values = [prism.getValue()]
      const stop = prism.onStale(() => values.push(prism.getValue()))
      return {values, stop}
    }
    const a = listen(pointerToPrism(atom.pointer.a.x))
    atom['_setKey']('b', {x: 1})
    atom['_setKey']('a', {x: 2})
    atom['_deleteKey']('b')
    atom['_deleteKey']('a')
    expect(a.values).toEqual([undefined, 2, undefined])

    // What listens to the whole record gets a new one each time
    const whole = listen(pointerToPrism(atom.pointer))
    atom['_setKey']('a', {x: 3})
    atom['_setKey']('b', {x: 4})
    atom['_deleteKey']('a')
    expect(whole.values).toEqual([
      {},
      {a: {x: 3}},
      {a: {x: 3}, b: {x: 4}},
      {b: {x: 4}},
    ])
    expect(a.values).toEqual([undefined, 2, undefined, 3, undefined])
    a.stop()
    whole.stop()
  })
})
