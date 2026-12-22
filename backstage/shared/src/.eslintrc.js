module.exports = {
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector: `:matches(ImportDeclaration[importKind!='type'], ExportNamedDeclaration[exportKind!='type'], ExportAllDeclaration[exportKind!='type'])[source.value=/^@unseenco\\u002Fbackstage(?!-)(?!\\u002F(dataverse|react)(\\u002F|$))/]`,
        message:
          '@unseenco/backstage-shared may not import @unseenco/backstage or @unseenco/backstage/studio modules except via type imports.',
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
