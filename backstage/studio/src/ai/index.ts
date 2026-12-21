// The Studio AI action layer: tools Claude calls to read and edit the open
// Studio, with edits landing in a preview the person applies or discards.
// No transport here; see planning/ai-support-side2-poc-plan.md.

export {
  AI_TOOL_DEFINITIONS,
  AI_TOOL_NAMES,
  getAiToolDefinition,
} from './toolDefinitions'
export type {
  AiToolDefinition,
  AiToolName,
  JsonSchema,
  ToolKind,
} from './toolDefinitions'
export {validateJsonSchema} from './validateJsonSchema'
export {runTool, runToolSync, isAiActionLayerAvailable} from './runTool'
export type {AiToolResult} from './runTool'
export {AiPreviewSession, getAiPreviewSession} from './previewSession'
export type {AiPreviewJson} from './previewSession'
export type {AiToolErrorCode, AiToolErrorJson} from './errors'
export {ADDRESS_SEPARATOR} from './addresses'
export {
  AiBridge,
  aiBridgeDisconnected,
  aiBridgeState,
  describeCallForActivity,
  fetchBridgeTransport,
  startAiBridgeWhenConnected,
} from './bridge'
export type {AiActivity, AiBridgeState, BridgeTransport} from './bridge'
export {startAiRelayWhenSignedIn, RelayClient} from './relay'
export {AiCallRunner, displayAgentName} from './callRunner'
