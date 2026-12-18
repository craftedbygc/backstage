import type {IncomingMessage, ServerResponse} from 'http'
import {DEV_SERVER_BASE_PATH} from './protocol'
import type {DevStateHandler, DevStateHandlerOptions} from './handler'
import {createDevStateHandler, DEFAULT_MAX_BODY_BYTES} from './handler'

/** Connect/Express-style middleware. */
export type NodeMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next?: (err?: unknown) => void,
) => void

function readBody(req: IncomingMessage, limit: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let tooLarge = false
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) {
        tooLarge = true
        return
      }
      if (!tooLarge) chunks.push(chunk)
    })
    req.on('end', () => resolve(tooLarge ? null : Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

/**
 * Adapts a {@link DevStateHandler} to Node's `(req, res, next)` middleware.
 * Requests outside `basePath` go to `next()` (or get a 404 without one).
 */
export function toNodeMiddleware(
  handler: DevStateHandler,
  opts: {basePath?: string; maxBodyBytes?: number} = {},
): NodeMiddleware {
  const basePath = (opts.basePath ?? DEV_SERVER_BASE_PATH).replace(/\/$/, '')
  const maxBodyBytes = opts.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES

  return (req, res, next) => {
    const pathname = (req.url ?? '/').split('?')[0]
    if (pathname !== basePath && !pathname.startsWith(basePath + '/')) {
      if (next) return next()
      res.statusCode = 404
      res.end()
      return
    }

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
              message: `State is larger than ${maxBodyBytes} bytes.`,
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
      if (next) return next(err)
      res.statusCode = 500
      res.end(String(err))
    })
  }
}

/** `createDevStateHandler` + `toNodeMiddleware` in one call. */
export function createDevStateMiddleware(
  options: DevStateHandlerOptions = {},
): NodeMiddleware {
  return toNodeMiddleware(createDevStateHandler(options), {
    basePath: options.basePath,
    maxBodyBytes: options.maxBodyBytes,
  })
}
