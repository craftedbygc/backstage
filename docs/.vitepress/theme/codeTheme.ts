import type {ThemeRegistration} from 'shiki'

/** Code colours from Studio's palette (its accent and version-side colours). */
export const codeTheme: ThemeRegistration = {
  name: 'backstage',
  type: 'dark',
  colors: {
    'editor.background': '#101012',
    'editor.foreground': '#d6d6d8',
  },
  tokenColors: [
    {scope: ['comment'], settings: {foreground: '#7f7f85'}},
    {scope: ['string', 'markup.inline.raw'], settings: {foreground: '#9fd3a6'}},
    {
      scope: ['constant.numeric', 'constant.language', 'constant.other.color'],
      settings: {foreground: '#f5d36b'},
    },
    {
      scope: ['keyword', 'storage', 'keyword.operator.new'],
      settings: {foreground: '#e8846f'},
    },
    {
      scope: ['keyword.operator', 'punctuation', 'meta.brace'],
      settings: {foreground: '#9c9ca1'},
    },
    {
      scope: ['entity.name.function', 'support.function'],
      settings: {foreground: '#eaddcd'},
    },
    {
      scope: [
        'entity.name.type',
        'support.type',
        'support.class',
        'entity.name.tag',
      ],
      settings: {foreground: '#6fc3e8'},
    },
    {
      scope: ['entity.other.attribute-name', 'support.type.property-name'],
      settings: {foreground: '#a9d9ee'},
    },
  ],
}
