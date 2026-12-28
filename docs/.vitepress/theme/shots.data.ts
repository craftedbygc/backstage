import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const file = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../shots/sizes.json',
)

/** CSS pixels, by picture name. Written by `yarn docs:screenshots`. */
export type ShotSizes = Record<string, {width: number; height: number}>

declare const data: ShotSizes
export {data}

export default {
  watch: ['../../shots/sizes.json'],
  load: (): ShotSizes =>
    fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {},
}
