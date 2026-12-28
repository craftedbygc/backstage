import path from 'node:path'
import {fileURLToPath} from 'node:url'
import fg from 'fast-glob'
import type {DemoEntry} from '../../../packages/playground/src/home/demoList'
import {readDemoEntries} from '../../../packages/playground/devEnv/demoEntries'

const sharedDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../packages/playground/src/shared',
)

declare const data: DemoEntry[]
export {data}

/** Every shared playground demo, read from its own `index.html`. */
export default {
  watch: ['../../../packages/playground/src/shared/*/index.html'],
  load: (): DemoEntry[] =>
    readDemoEntries(
      'shared',
      fg.sync('*/index.html', {cwd: sharedDir, absolute: true}),
    ),
}
