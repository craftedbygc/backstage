const path = require('path')
const {includeIgnoreFile} = require('@eslint/compat')
const tseslint = require('typescript-eslint')
const importPlugin = require('eslint-plugin-import')
const react = require('eslint-plugin-react')
const tsdoc = require('eslint-plugin-tsdoc')
const unusedImports = require('eslint-plugin-unused-imports')
const noRelativeImports = require('./devEnv/eslint/rules/no-relative-imports')

const tests = ['**/*.test.ts', '**/*.test.tsx']

/**
 * Keeps the packages under `backstage/` from importing each other at runtime.
 *
 * @param {string} dir - The folder the rule applies to
 * @param {string} forbiddenSource - Regex that matches the forbidden import paths
 * @param {string} message
 */
const packageBoundary = (dir, forbiddenSource, message) => ({
  files: [`${dir}/**/*.ts`, `${dir}/**/*.tsx`],
  // Tests aren't bundled, and many of them need both core and Studio
  ignores: tests,
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        // esquery needs slashes in a regex to be escaped like this
        selector: `:matches(ImportDeclaration[importKind!='type'], ExportNamedDeclaration[exportKind!='type'], ExportAllDeclaration[exportKind!='type'])[source.value=/${forbiddenSource.replaceAll('/', '\\u002F')}/]`,
        message,
      },
    ],
  },
})

/**
 * @remarks
 * Notes on plugins we _don't_ use:
 *
 *  ## plugin:react-hooks
 *  We don't use the react hooks plugin because it disallows valid use-cases
 *  such as this:
 *
 *  ```ts
 *  export default function useValToAtom<S>(val: S): Atom<S> {
 *  const atom = useMemo(() => {
 *    return new Atom(val)
 *  }, []) // <-- we don't _need_ to include `val` here, but the lint rule will require it
 *
 *  useLayoutEffect(() => {
 *    atom.setState(val)
 *  }, [val]) // <-- we also know `atom` will never change, but the lint rule doesn't
 *
 *  return atom
 * ```
 */
module.exports = tseslint.config(
  includeIgnoreFile(path.join(__dirname, '.gitignore')),
  {
    ignores: [
      // Folders such as .yarn, .claude/worktrees and docs/.vitepress
      '**/.*/**',
      '**/*.d.ts',
      '**/*.ignore.ts',
      'compat-tests/*',
      'packages/*/spikes/*',
      'packages/playground/build/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      import: importPlugin,
      react,
      tsdoc,
      'unused-imports': unusedImports,
    },
    settings: {react: {version: '19.2'}},
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        tsconfigRootDir: __dirname,
        // Files with JSX import React as a value, which isn't needed but also isn't worth reporting
        jsxPragma: 'React',
        project: [
          './backstage/tsconfig.json',
          './packages/*/tsconfig.json',
          './packages/*/devEnv/tsconfig.json',
          './devEnv/tsconfig.json',
          './devEnv/evals/tsconfig.json',
          './compat-tests/tsconfig.json',
        ],
      },
    },
    rules: {
      'unused-imports/no-unused-imports': 'warn',
      'tsdoc/syntax': 'warn',
      'no-debugger': 'error',
      'react/no-deprecated': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lodash',
              message: 'Use lodash-es which is tree-shaking friendly',
            },
          ],
        },
      ],
      '@typescript-eslint/await-thenable': 'warn',
      '@typescript-eslint/only-throw-error': 'warn',
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        {considerDefaultExhaustiveForUnions: true},
      ],
      '@typescript-eslint/consistent-type-imports': [
        'warn',
        {prefer: 'type-imports'},
      ],
      '@typescript-eslint/no-floating-promises': 'warn',
    },
  },
  {
    files: ['packages/**/*.ts', 'packages/**/*.tsx'],
    rules: {'import/no-extraneous-dependencies': 'error'},
  },
  {
    files: ['backstage/**/*.ts', 'backstage/**/*.tsx'],
    plugins: {local: {rules: {'no-relative-imports': noRelativeImports}}},
    rules: {
      'local/no-relative-imports': [
        'warn',
        {
          aliases: [
            {
              name: '@unseenco/backstage',
              path: path.join(__dirname, 'backstage/core/src'),
            },
            {
              name: '@unseenco/backstage-shared',
              path: path.join(__dirname, 'backstage/shared/src'),
            },
            {
              name: '@unseenco/backstage/studio',
              path: path.join(__dirname, 'backstage/studio/src'),
            },
          ],
        },
      ],
    },
  },
  packageBoundary(
    'backstage/core/src',
    '^@unseenco/backstage/studio(-lite)?(/|$)',
    '@unseenco/backstage may not import @unseenco/backstage/studio modules except via type imports.',
  ),
  packageBoundary(
    'backstage/studio/src',
    '^@unseenco/backstage(?!-)(?!/(studio|studio-lite|dataverse|react|gsap|threejs|dev-server|server|browser-bundles)(/|$))',
    '@unseenco/backstage/studio may not import @unseenco/backstage modules except via type imports.',
  ),
  packageBoundary(
    'backstage/shared/src',
    '^@unseenco/backstage(?!-)(?!/(dataverse|react)(/|$))',
    '@unseenco/backstage-shared may not import @unseenco/backstage or @unseenco/backstage/studio modules except via type imports.',
  ),
)
