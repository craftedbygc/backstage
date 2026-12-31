/**
 * Whether `value` is an object made with `{}` or `Object.create(null)`, and not
 * an array, a class instance or a pointer. Like lodash's `isPlainObject`.
 */
export default function isPlainObject(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value)
  // `Object.prototype` of this realm or of another, such as an iframe's
  return (
    proto === null ||
    (Object.getPrototypeOf(proto) === null &&
      Object.prototype.hasOwnProperty.call(proto, 'constructor'))
  )
}
