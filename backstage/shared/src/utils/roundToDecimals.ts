/**
 * Rounds to `decimals` decimal places, like lodash's `round`. It moves the point
 * in the written number, since `1.005 * 100` is `100.49999999999999`.
 */
export default function roundToDecimals(
  value: number,
  decimals: number,
): number {
  // Beyond 292 places, moving the point overflows
  const places = Math.min(Math.trunc(decimals) || 0, 292)
  if (places === 0 || !Number.isFinite(value)) return Math.round(value)
  return movePoint(Math.round(movePoint(value, places)), -places)
}

function movePoint(value: number, places: number): number {
  // Also keeps the sign of `-0`, which is written `0`
  if (value === 0) return value
  const [digits, exponent] = `${value}e`.split('e')
  return Number(`${digits}e${Number(exponent) + places}`)
}
