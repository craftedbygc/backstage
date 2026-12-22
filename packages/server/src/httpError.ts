import type {VersionsErrorCode} from './protocol'

/** An error the handler answers with `{ok: false, error, message}`. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: VersionsErrorCode,
    message: string,
  ) {
    super(message)
  }
}
