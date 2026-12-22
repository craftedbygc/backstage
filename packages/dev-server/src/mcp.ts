// The dev server's MCP endpoint, `POST /__backstage/mcp`. The protocol and
// tools are in `mcpCore.ts`, shared with the hosted server; this connects
// them to the local long-polling relay.

import {McpToolError, handleMcpJsonRpc} from './mcpCore'
import type {McpBackend} from './mcpCore'
import {RelayError} from './relay'
import type {BridgeRelay} from './relay'

export {MCP_PROTOCOL_VERSIONS, mcpToolList} from './mcpCore'

function backendFor(relay: BridgeRelay): McpBackend {
  const asToolError = (err: unknown): unknown =>
    err instanceof RelayError ? new McpToolError(err.code, err.message) : err
  return {
    noteClient(name) {
      relay.noteMcpClient(name ?? relay.mcpClient?.name ?? 'MCP client')
    },
    listSessions: () => relay.listSessions(),
    useSession(sessionId) {
      try {
        relay.useSession(sessionId)
      } catch (err) {
        throw asToolError(err)
      }
    },
    async call(name, args) {
      try {
        return await relay.call(name, args ?? {})
      } catch (err) {
        throw asToolError(err)
      }
    },
  }
}

/**
 * Handles a request to the MCP endpoint. The caller has already checked the
 * Host header and the token.
 */
export function handleMcpRequest(
  request: Request,
  ctx: {relay: BridgeRelay; serverVersion: string},
): Promise<Response> {
  return handleMcpJsonRpc(request, {
    backend: backendFor(ctx.relay),
    serverName: 'backstage',
    serverVersion: ctx.serverVersion,
  })
}
