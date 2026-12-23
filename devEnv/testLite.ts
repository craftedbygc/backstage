/**
 * Runs the unit tests that Lite mode can change: those that import, directly or
 * not, a file that reads `__BACKSTAGE_LITE__`. Every other test compiles to the
 * same code as in `yarn test`, so running it again checks nothing.
 *
 *   yarn test:lite
 */
import {execFileSync, spawnSync} from 'child_process'
import path from 'path'

const root = path.join(__dirname, '..')

const filesReadingTheFlag = execFileSync(
  'git',
  // `--untracked` so a new file counts before it is committed.
  ['grep', '-l', '--untracked', '__BACKSTAGE_LITE__', '--', '*.ts', '*.tsx'],
  {cwd: root, encoding: 'utf8'},
)
  .split('\n')
  .filter((file) => /^(backstage|packages)\//.test(file))
  .map((file) => path.join(root, file))

const {status} = spawnSync(
  process.execPath,
  [
    require.resolve('jest/bin/jest'),
    '--findRelatedTests',
    ...filesReadingTheFlag,
  ],
  {
    cwd: root,
    stdio: 'inherit',
    env: {...process.env, BACKSTAGE_LITE_TEST: '1'},
  },
)

process.exitCode = status ?? 1
