import type * as Dataverse from '@unseenco/backstage/dataverse'
import {
  Atom,
  getPointerParts,
  isPointer,
  pointerToPrism,
  prism,
  val,
} from '@unseenco/backstage/dataverse'

const loadAnotherCopy = () => {
  let copy: typeof Dataverse
  jest.isolateModules(() => {
    copy = require('@unseenco/backstage/dataverse')
  })
  return copy!
}

describe('pointers', () => {
  const atom = new Atom({a: {b: 1}})

  test('are the same object, with the same prism, every time', () => {
    expect(atom.pointer.a.b).toBe(atom.pointer.a.b)
    expect(pointerToPrism(atom.pointer.a.b)).toBe(
      pointerToPrism(atom.pointer.a.b),
    )
    expect(getPointerParts(atom.pointer.a.b)).toEqual({
      root: atom,
      path: ['a', 'b'],
    })
  })

  test('have no keys, so that walking through one ends', () => {
    expect(Object.keys(atom.pointer.a)).toEqual([])
    expect(JSON.stringify({pointer: atom.pointer.a})).toBe('{"pointer":{}}')
  })

  test('stay as they are when something is assigned to them', () => {
    const {a} = atom.pointer as any
    a.path = ['other']
    a.b = 5
    expect(getPointerParts(a).path).toEqual(['a'])
    expect(val(a.b)).toBe(1)
  })

  test('are told from other values', () => {
    expect(isPointer(atom.pointer.a)).toBe(true)
    for (const value of [undefined, null, 0, 'a', {}, [], () => {}, atom]) {
      expect(isPointer(value)).toBe(false)
    }
  })

  test('work with another copy of dataverse', () => {
    const other = loadAnotherCopy()
    expect(other.Atom).not.toBe(Atom)
    const otherAtom = new other.Atom({a: {b: 1}})

    expect(isPointer(otherAtom.pointer.a.b)).toBe(true)
    const sum = prism(
      () => val(atom.pointer.a.b) + val(otherAtom.pointer.a.b as any),
    )
    const stop = sum.keepHot()
    expect(sum.getValue()).toBe(2)
    otherAtom.setByPointer((p) => p.a.b, 5)
    expect(sum.getValue()).toBe(6)
    stop()
    expect(other.pointerToPrism(otherAtom.pointer.a.b).isHot).toBe(false)
  })
})
