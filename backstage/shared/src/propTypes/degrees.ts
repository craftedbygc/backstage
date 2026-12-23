import {roundNumberToPrecision} from './numberPrecision'

const DEGREES_PER_RADIAN = 180 / Math.PI

export const radiansToDegrees = (radians: number): number =>
  radians * DEGREES_PER_RADIAN

/** Extra decimals kept in radians so `precision` decimals of a degree survive. */
const EXTRA_RADIAN_DECIMALS = 5

/**
 * What to store for an angle typed as `degrees`: rounded so saved state stays
 * readable, finely enough that it shows as the same number again.
 */
export const degreesToRadians = (degrees: number, precision: number): number =>
  roundNumberToPrecision(
    degrees / DEGREES_PER_RADIAN,
    precision + EXTRA_RADIAN_DECIMALS,
  )
