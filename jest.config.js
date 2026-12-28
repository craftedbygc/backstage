const rootRe = __dirname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** @type {import('jest').Config} */
module.exports = {
  // testRegex instead of testMatch: micromatch globs never match dot-directories
  // (e.g. `.claude/worktrees/<name>/` in the rootDir path), so testMatch finds 0 tests
  // when the checkout lives under a dot-directory. Anchored to rootDir so nested
  // worktrees are not picked up from the main checkout.
  testRegex: [
    `^${rootRe}[\\\\/](packages|backstage)[\\\\/][^\\\\/]+[\\\\/]src[\\\\/].*\\.test\\.ts$`,
    `^${rootRe}[\\\\/](backstage[\\\\/])?devEnv[\\\\/].*\\.test\\.ts$`,
  ],
  modulePathIgnorePatterns: ['<rootDir>/\\.claude/worktrees/'],
  moduleNameMapper: {
    // Before the aliases: the first match wins.
    '\\.(css|svg|png|woff2)$': 'identity-obj-proxy',
    ...require('./devEnv/getAliasesFromTsConfig').getAliasesFromTsConfigForJest(),
    'lodash-es/(.*)': 'lodash/$1',
    'lodash-es': 'lodash',
    // ES modules that jest can't handle at the moment.
    uuid: '<rootDir>/node_modules/uuid/dist/index.js',
    nanoid: '<rootDir>/node_modules/nanoid/index.cjs',
    'nanoid/non-secure': '<rootDir>/node_modules/nanoid/non-secure/index.cjs',
    'react-merge-refs': '<rootDir>/devEnv/jestStubs/react-merge-refs.js',
    // Jest doesn't resolve this package import inside Base UI's tabs.
    '^#prehydration/tabs/indicator$':
      '<rootDir>/node_modules/@base-ui/react/internals/prehydrationScript.stub.js',
  },
  // `three/tsl` and `three/webgpu` ship ESM only; transform just those builds
  // (and the shared `three.core.js` chunk they import) so TSL tests can run,
  // and `TransformControls`, whose handles the Three.js extension replaces.
  transformIgnorePatterns: [
    '[\\\\/]node_modules[\\\\/](?!three[\\\\/](build[\\\\/]three\\.(tsl|webgpu|core)|examples[\\\\/]jsm[\\\\/]controls[\\\\/]TransformControls)\\.js$)',
  ],
  setupFiles: ['./backstage/shared/src/setupTestEnv.ts'],
  automock: false,
  transform: {
    '^.+\\.tsx?$': [
      'jest-esbuild',
      {
        sourcemap: true,
        supported: {
          'dynamic-import': false,
        },
        define: {
          __BACKSTAGE_LITE__:
            process.env.BACKSTAGE_LITE_TEST === '1' ? 'true' : 'false',
        },
      },
    ],
    '^.+\\.js$': [
      'jest-esbuild',
      {
        sourcemap: true,
        supported: {
          'dynamic-import': false,
        },
        define: {
          __BACKSTAGE_LITE__:
            process.env.BACKSTAGE_LITE_TEST === '1' ? 'true' : 'false',
        },
      },
    ],
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
}
