/**
 * Wire protocol of the dev server. Studio has its own copy in
 * `backstage/shared/src/devServerProtocol.ts` (this package can't import the
 * private shared package at runtime); `protocol.test.ts` keeps them equal.
 *
 * Wire protocol shared by `@unseenco/backstage/dev-server` and Studio.
 *
 * The dev server is a local process (standalone, or mounted in the app's own
 * dev server) that writes a project's state file when Studio asks it to.
 */

/** Path the dev server is mounted at, on its own port or on the app's origin. */
export const DEV_SERVER_BASE_PATH = '/__backstage'

/** Port `backstage dev` listens on when run standalone. */
export const DEV_SERVER_DEFAULT_PORT = 4718

/** Bumped when the routes or payloads change incompatibly. */
export const DEV_SERVER_API_VERSION = 1

/**
 * Every request except a CORS preflight must carry this header (value `1`).
 * A custom header forces browsers to preflight cross-origin requests, so a
 * random website can't write files through the dev server.
 */
export const DEV_SERVER_REQUEST_HEADER = 'x-backstage-dev'

/** Optional shared secret, when the dev server is started with a token. */
export const DEV_SERVER_TOKEN_HEADER = 'x-backstage-token'

/**
 * Sent with a write: the revision Studio believes is on disk. The dev server
 * answers 409 if the file's latest revision is different (it changed on disk
 * since the page loaded it). Leave it out to overwrite regardless.
 */
export const DEV_SERVER_EXPECT_REVISION_HEADER = 'x-backstage-expect-revision'

/** Config file the dev server reads, looked up from the working directory upwards. */
export const DEV_SERVER_CONFIG_FILE = 'backstage.config.json'

export type DevServerHealth = {
  ok: true
  name: 'backstage-dev-server'
  apiVersion: number
  /** Project ids that have a state file configured. */
  projects: string[]
  /** Set when the config file is missing or invalid. */
  configError?: string
  /**
   * Each configured project's latest revision on disk (`null` when the file
   * doesn't exist or can't be read). Studio polls this to notice files that
   * change outside it, such as after a git pull.
   */
  revisions?: Record<string, string | null>
  /** Set when the server relays Claude's MCP calls to Studio tabs. */
  bridge?: boolean
}

export type DevServerWriteResult = {
  ok: true
  projectId: string
  /** Path of the written file, relative to the config file's folder. */
  path: string
  bytes: number
  revision: string | undefined
}

/**
 * Body of `POST /open/:projectId`, which opens the project's state file in the
 * developer's editor. With an object, the editor jumps to that object's entry
 * (its static overrides, else its tracks, else its sheet).
 */
export type DevServerOpenRequest = {
  sheetId?: string
  objectKey?: string
}

export type DevServerOpenResult = {
  ok: true
  /** Path of the opened file, relative to the config file's folder. */
  path: string
  /** 1-based line the editor was sent to. */
  line: number
  /** Command name of the editor that was started, e.g. `code`. */
  editor: string
}

export type DevServerError = {
  ok: false
  error:
    | 'bad-request'
    | 'forbidden'
    | 'not-found'
    | 'unknown-project'
    | 'changed-on-disk'
    | 'too-large'
    | 'config'
    | 'write-failed'
    | 'no-editor'
  message: string
  /** For `changed-on-disk`: the latest revision in the file. */
  revision?: string
}

// --- Claude over MCP (AI support, local proof of concept) -----------------
//
// `POST /mcp` is the MCP endpoint (streamable HTTP, JSON responses only). It
// runs no tools itself: each call is relayed to an open Studio tab, which
// long-polls `POST /bridge/poll`, runs the call on its action layer and
// answers with `POST /bridge/result`.

/** Longest a bridge poll is held open before it returns with no calls. */
export const DEV_SERVER_BRIDGE_POLL_MS = 25_000

/** A tool call relayed to a Studio tab. */
export type BridgeCall = {
  id: string
  name: string
  args: unknown
}

/** What a Studio tab tells the dev server about itself on every poll. */
export type BridgeSessionInfo = {
  pageUrl: string
  title: string
  projects: string[]
  /** When the tab last had focus (ms since epoch), 0 if never. */
  focusedAt: number
}

export type BridgePollRequest = {
  sessionId: string
  info: BridgeSessionInfo
}

export type BridgePollResponse = {
  ok: true
  calls: BridgeCall[]
  /** The MCP client that last called the dev server, if any. */
  mcpClient?: {name: string; lastSeenAt: number}
}

export type BridgeToolResult =
  | {ok: true; result: unknown}
  | {
      ok: false
      error: {code: string; message: string; path?: string; hint?: string}
    }

export type BridgeResultRequest = {
  sessionId: string
  callId: string
  result: BridgeToolResult
}

/** Sent when the tab gains focus or closes. */
export type BridgeEventRequest = {
  sessionId: string
  event: 'focus' | 'bye'
}
