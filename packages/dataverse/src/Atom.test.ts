import {Atom, pointerToPrism, prism, val} from '@unseenco/backstage/dataverse'
import type {Prism} from '@unseenco/backstage/dataverse'

describe(`Atom`, () => {
  test('releases the internal scopes of paths that are no longer observed', () => {
    const atom = new Atom({a: {b: {c: 1}}})
    const rootScope = (atom as any)._rootScope

    const untap1 = pointerToPrism(atom.pointer.a.b.c).keepHot()
    const untap2 = pointerToPrism(atom.pointer.a).keepHot()
    expect(rootScope.children.get('a').children.size).toBe(1)
    untap1()
    expect(rootScope.children.get('a').children).toBe(undefined)
    untap2()
    expect(rootScope.children).toBe(undefined)

    // and observing the same path again still works
    const c = pointerToPrism(atom.pointer.a.b.c)
    const untap3 = c.keepHot()
    atom.setByPointer((p) => p.a.b.c, 2)
    expect(c.getValue()).toBe(2)
    untap3()
  })

  test('keeps the scopes above a path that is observed', () => {
    const atom = new Atom({a: {b: 1}})
    const stopA = pointerToPrism(atom.pointer.a).keepHot()
    const b = pointerToPrism(atom.pointer.a.b)
    const stopB = b.keepHot()
    stopA()
    atom.set({a: {b: 2}})
    expect(b.getValue()).toBe(2)
    stopB()
    expect((atom as any)._rootScope.children).toBe(undefined)
  })

  test('tells every prism of the same path, and only those whose value changed', () => {
    const atom = new Atom({a: {b: 1, c: 1}, d: 1})
    const stale: string[] = []
    const listen = (name: string, prism: Prism<unknown>) => {
      prism.onStale(() => {
        stale.push(name)
        prism.getValue()
      })
    }
    listen('root', atom.prism)
    listen('a', pointerToPrism(atom.pointer.a))
    listen('b', pointerToPrism(atom.pointer.a.b))
    listen('b too', atom.pointerToPrism(atom.pointer.a.b))
    listen('c', pointerToPrism(atom.pointer.a.c))
    listen('d', pointerToPrism(atom.pointer.d))
    atom.setByPointer((p) => p.a.b, 2)
    expect(stale).toEqual(['root', 'a', 'b', 'b too'])

    stale.length = 0
    atom.set(atom.get())
    expect(stale).toEqual([])
  })

  test('tells of the props of class instances, and the length of lists', () => {
    class Point {
      constructor(readonly x: number) {}
    }
    const atom = new Atom({point: new Point(1), list: [1]})
    const x = pointerToPrism(atom.pointer.point.x)
    const length = pointerToPrism((atom.pointer.list as any).length)
    x.keepHot()
    length.keepHot()
    atom.set({point: new Point(2), list: [1, 2]})
    expect([x.getValue(), length.getValue()]).toEqual([2, 2])
  })

  test('can be set by the listeners of an earlier change', () => {
    const atom = new Atom({a: 0, b: 0})
    const a = pointerToPrism(atom.pointer.a)
    const b = pointerToPrism(atom.pointer.b)
    const seen: number[] = []
    a.onStale(() => {
      if (a.getValue() === 1) atom.set({a: 1, b: 5})
    })
    b.onStale(() => seen.push(b.getValue()))
    atom.set({a: 1, b: 1})
    expect(seen[seen.length - 1]).toBe(5)
    atom.setByPointer((p) => p.b, 6)
    expect(seen[seen.length - 1]).toBe(6)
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

  test('sets and deletes keys while a cold prism is calculated', () => {
    const atom = new Atom<Record<string, number>>({})
    const keys = prism(() => Object.keys(val(atom.pointer)).join())
    const all = prism(() => {
      const seen = [val(keys)]
      atom['_setKey']('a', 1)
      seen.push(val(keys))
      atom['_deleteKey']('a')
      return [...seen, val(keys)]
    })
    expect(all.getValue()).toEqual(['', 'a', ''])
  })
})
