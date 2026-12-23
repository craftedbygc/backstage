/** Lint rules that only exist in this repo, loaded by `.oxlintrc.json`. */
module.exports = {
  meta: {name: 'local'},
  rules: {
    'no-relative-imports': require('./rules/no-relative-imports'),
    'package-boundary': require('./rules/package-boundary'),
  },
}
