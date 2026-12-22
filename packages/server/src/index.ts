/**
 * Backstage versions server: stores named versions of project state that
 * remote sites save, for local dev to preview and merge.
 *
 * Runtime-neutral (web `Request`/`Response` and Web Crypto): runs on Node 18+,
 * Cloudflare Workers and Deno. Node helpers and filesystem storage are in
 * `./node`.
 *
 * @packageDocumentation
 */
export {createVersionsHandler} from './handler'
export type {
  RelayGateway,
  RelayWho,
  VersionsHandler,
  VersionsHandlerOptions,
} from './handler'
export {d1Identity} from './identity/d1'
export type {
  AuditRecord,
  IdentityStore,
  MembershipRecord,
  PersonRecord,
  StudioSessionRecord,
} from './identity/types'
export type {GoogleConfig} from './identity/google'
export {memoryStorage} from './storage/memory'
export {cloudflareStorage, versionBodyKey} from './storage/cloudflare'
export type {
  CloudflareStorageOptions,
  D1DatabaseLike,
  D1StatementLike,
  R2BucketLike,
} from './storage/cloudflare'
export {
  decryptKey,
  encryptKey,
  generateKey,
  keyKind,
  sha256Hex,
  ulid,
} from './crypto'
export type {KeyKind} from './crypto'
export {
  StorageConflictError,
  applyVersionPatch,
  pageVersions,
  summarizeProject,
} from './storage/types'
export type {
  AccountRecord,
  Directory,
  KeyRecord,
  ListVersionsQuery,
  ProjectSummary,
  SiteRecord,
  VersionBody,
  VersionPatchRecord,
  VersionRecord,
  VersionScope,
  VersionStore,
  VersionsStorage,
} from './storage/types'
export * from './protocol'
