/**
 * Rewrites the lists in the docs that come from the code (see
 * `docsSync.test.ts`): `yarn docs:sync`.
 */
import {spawnSync} from 'child_process'
import path from 'path'

const {status} = spawnSync(
  process.execPath,
  [require.resolve('jest/bin/jest'), 'devEnv/docsSync'],
  {
    cwd: path.join(__dirname, '../..'),
    stdio: 'inherit',
    env: {...process.env, DOCS_SYNC: '1'},
  },
)

process.exitCode = status ?? 1
