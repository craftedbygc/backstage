import type {Vec3} from './pathValue'

export const add = (a: Vec3, b: Vec3, scale = 1): Vec3 => [
  a[0] + b[0] * scale,
  a[1] + b[1] * scale,
  a[2] + b[2] * scale,
]
export const subtract = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1)
export const scaled = (a: Vec3, k: number): Vec3 => [
  a[0] * k,
  a[1] * k,
  a[2] * k,
]
export const dot = (a: Vec3, b: Vec3): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const lengthOf = (a: Vec3): number => Math.hypot(a[0], a[1], a[2])
export const distanceBetween = (a: Vec3, b: Vec3): number =>
  lengthOf(subtract(a, b))
export const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v))
