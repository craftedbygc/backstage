import {types} from '@unseenco/backstage'

/** A number in radians that Studio shows in degrees. */
export const angle = (
  radians: number,
  opts: Parameters<typeof types.number>[1] = {},
) => types.number(radians, {display: 'degrees', ...opts})

/** The x / y / z of an Euler as {@link angle}s. */
export const eulerProps = (euler: {x: number; y: number; z: number}) => ({
  x: angle(euler.x),
  y: angle(euler.y),
  z: angle(euler.z),
})
