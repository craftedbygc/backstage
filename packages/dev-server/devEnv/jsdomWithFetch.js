const {TestEnvironment} = require('jest-environment-jsdom')

/**
 * jsdom plus Node's own Request and Response, which jsdom doesn't have.
 * Request only takes a signal from Node's own AbortController.
 */
module.exports = class extends TestEnvironment {
  async setup() {
    await super.setup()
    Object.assign(this.global, {
      Request,
      Response,
      Headers,
      AbortController,
      AbortSignal,
    })
  }
}
