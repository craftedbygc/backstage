module.exports = {
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector: `:matches(ImportDeclaration[importKind!='type'], ExportNamedDeclaration[exportKind!='type'], ExportAllDeclaration[exportKind!='type'])[source.value=/^@unseenco\\u002Fbackstage\\u002Fstudio(-lite)?(\\u002F|$)/]`,
        message:
          '@unseenco/backstage may not import @unseenco/backstage/studio modules except via type imports.',
      },
    ],
  },
  overrides: [
    {
      // Tests aren't bundled, and many of them need both core and Studio
      files: ['*.test.ts', '*.test.tsx'],
      rules: {'no-restricted-syntax': 'off'},
    },
  ],
}
