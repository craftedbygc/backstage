/**
 * Local dev server for Backstage Studio: lets Studio write a project's state
 * file into your repo. Run it standalone with `npx backstage dev`, or mount it
 * in your own dev server.
 *
 * @packageDocumentation
 */
export {createDevStateHandler, DEFAULT_MAX_BODY_BYTES} from './handler'
export {DEFAULT_BACKUP_COUNT} from './backups'
export type {LaunchEditor, EditorLaunch} from './openInEditor'
export type {
  DevStateHandler,
  DevStateHandlerOptions,
  DevServerMcpOptions,
  DevServerMcpInfo,
} from './handler'
export {toNodeMiddleware, createDevStateMiddleware} from './node'
export type {RelayTimings} from './relay'
export type {NodeMiddleware} from './node'
export {loadConfig, findConfigFile} from './config'
export type {DevServerConfig, LoadedConfig} from './config'
export {
  DEV_SERVER_BASE_PATH,
  DEV_SERVER_DEFAULT_PORT,
  DEV_SERVER_API_VERSION,
} from './protocol'
export {
  validateProjectState,
  formatStateProblems,
  SUPPORTED_DEFINITION_VERSIONS,
} from './validateState'
export type {StateProblem, StateValidation} from './validateState'
export {projectStateSchema} from './stateSchema'
