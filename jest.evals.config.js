// Agent evals: real requests against Studio's agent tools, through headless
// Claude Code. Not part of `yarn test`: they need a signed-in `claude` and use
// its quota. See devEnv/evals/README.md.
const base = require('./jest.config')

const rootRe = __dirname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** @type {import('jest').Config} */
module.exports = {
  ...base,
  testRegex: [`^${rootRe}[\\\\/]devEnv[\\\\/]evals[\\\\/].*\\.eval\\.ts$`],
  testEnvironment: './devEnv/evals/environment.js',
  testTimeout: 1000 * 60 * 60,
}
