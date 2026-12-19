/**
 * Node helpers: filesystem storage and an `http` server around the handler.
 */
import http from 'http'
import type {IncomingMessage, ServerResponse} from 'http'
import * as nodeCrypto from 'crypto'
import {createVersionsHandler} from './handler'
import type {VersionsHandler, VersionsHandlerOptions} from './handler'
import {VERSIONS_LIMITS} from './protocol'

export {fileStorage} from './storage/fs'
export * from './index'

// Node 18 has Web Crypto but doesn't make it global.
if (!(globalThis as {crypto?: unknown}).crypto) {
  Object.defineProperty(globalThis, 'crypto', {
    // Typed loosely: this repo's @types/node predates `webcrypto`.
    value: (nodeCrypto as unknown as {webcrypto: unknown}).webcrypto,
    configurable: true,
  })
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size <= limit) chunks.push(chunk)
    })
    req.on('end', () => resolve(size > limit ? null : Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

/** Adapts the web handler to Node's `(req, res)` listener. */
export function toNodeListener(
  handler: VersionsHandler,
  opts: {maxBodyBytes?: number} = {},
): (req: IncomingMessage, res: ServerResponse) => void {
  const maxBodyBytes = opts.maxBodyBytes ?? VERSIONS_LIMITS.maxBodyBytes
  return (req, res) => {
    void (async () => {
      const method = req.method ?? 'GET'
      const headers = new Headers()
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue
        headers.set(key, Array.isArray(value) ? value.join(', ') : value)
      }
      let body: Buffer | null = null
      if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
        body = await readBody(req, maxBodyBytes)
        if (body === null) {
          res.statusCode = 413
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(
            JSON.stringify({
              ok: false,
              error: 'too-large',
              message: `Body is larger than ${maxBodyBytes} bytes.`,
            }),
          )
          return
        }
      }
      const request = new Request(
        `http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`,
        {method, headers, body: body ? new Uint8Array(body) : undefined},
      )
      const response = await handler(request)
      res.statusCode = response.status
      response.headers.forEach((value, key) => res.setHeader(key, value))
      res.end(Buffer.from(await response.arrayBuffer()))
    })().catch((err) => {
      res.statusCode = 500
      res.end(String(err))
    })
  }
}

/** An `http.Server` running the versions handler. Call `.listen()` on it. */
export function createVersionsServer(
  options: VersionsHandlerOptions,
): http.Server {
  return http.createServer(
    toNodeListener(createVersionsHandler(options), {
      maxBodyBytes: options.maxBodyBytes,
    }),
  )
}
