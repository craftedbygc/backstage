export type {
  ILogger,
  IUtilLogger,
  IBackstageConsoleLogger,
  IBackstageLogIncludes,
  IBackstageLogSource,
  IBackstageLoggerConfig,
  IBackstageLoggingConfig,
  IBackstageInternalLogger,
} from './_logger/logger'
import {
  createBackstageInternalLogger,
  BackstageLoggerLevel,
} from './_logger/logger'
export {
  BackstageLoggerLevel,
  createBackstageInternalLogger,
} from './_logger/logger'

const internal = createBackstageInternalLogger(console, {
  _debug: function () {},
  _error: function () {},
})

internal.configureLogging({
  dev: true,
  min: BackstageLoggerLevel.TRACE,
})

export default internal
  .getLogger()
  .named('Backstage.js (default logger)')
  .utilFor.dev()
