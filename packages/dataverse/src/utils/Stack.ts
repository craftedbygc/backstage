/**
 * A stack backed by an array, so pushing doesn't allocate.
 */
export default class Stack<Data> {
  private readonly _items: Data[] = []

  peek(): Data | undefined {
    return this._items[this._items.length - 1]
  }

  pop(): Data | undefined {
    return this._items.pop()
  }

  push(data: Data) {
    this._items.push(data)
  }
}
