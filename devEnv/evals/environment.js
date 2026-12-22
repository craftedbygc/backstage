const JSDOMEnvironment = require('jest-environment-jsdom')

/** jsdom for Studio, plus Node's fetch classes for the MCP endpoint. */
module.exports = class extends (JSDOMEnvironment.default ?? JSDOMEnvironment) {
  async setup() {
    await super.setup()
    Object.assign(this.global, {Request, Response, Headers})
  }
}
