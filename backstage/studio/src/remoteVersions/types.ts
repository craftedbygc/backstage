import type {
  PublishRequestInput,
  RemoteVersion,
  RemoteVersionMeta,
  SaveVersionInput,
  VersionPatch,
  VersionStatus,
  VersionsErrorCode,
} from '@unseenco/backstage-shared/versionsProtocol'

import type {StudioSignIn} from './signIn'

export type {StudioSignIn}
export type {
  PublishRequestInput,
  RemoteVersion,
  RemoteVersionMeta,
  SaveVersionInput,
  VersionPatch,
  VersionStatus,
}

/** Where a version is kept: by the dev server, or by the remote provider. */
export type VersionPlace = 'computer' | 'remote'

/** Enough to find a version. */
export type VersionRef = {projectId: string; id: string; place: VersionPlace}

/** A version in a list, with where it's kept. */
export type PlacedVersion = RemoteVersionMeta & {place: VersionPlace}

/** What a provider learns when it checks its access. */
export type RemoteVersionsAccess = {
  site: {id: string; name: string}
  /** Which key is in use, for the panel footer. */
  key?: {id: string; name: string}
  /** Agents may reach this site's Studio tabs (the Backstage server says so). */
  agents?: boolean
  /**
   * Set when the signed-in person needn't set Claude up: they have connected
   * it (`connected`), or their organisation can do it for them (`automatic`).
   */
  claude?: 'connected' | 'automatic'
}

/**
 * Where remote versions live. Studio fills in `projectId` from the project
 * (`getProject(id)`), so there's no project picker.
 *
 * `httpVersionsProvider()` talks to the Backstage versions server; implement
 * this interface to keep versions anywhere else.
 */
export interface RemoteVersionsProvider {
  /** Site id, shown in the panel and used to scope stored keys. */
  readonly site: string

  /**
   * Set when versions stay in this browser, so nobody else sees them: Studio
   * words the panel and Save version that way, and asks for no name. It takes
   * the place of the dev server's "On this computer" versions.
   */
  readonly inBrowser?: boolean

  /**
   * Present when the provider needs a site access key (`bs_site_…`). Studio
   * asks for one with the Enter access key dialog, and hands over keys from
   * `?backstage=bs_site_…`.
   */
  readonly accessKey?: {
    has(): boolean
    /** Stores the key (or forgets it, with `undefined`). */
    set(key: string | undefined): void
  }

  /**
   * Present when people can sign in instead of using a key (the Backstage
   * versions server). While signed in, requests use the person's session and
   * their name is the author of saved versions. Without a key too, Studio
   * offers Rename and Delete only on versions whose `author.id` is theirs.
   */
  readonly signIn?: StudioSignIn

  /**
   * Checks the current key, or `candidateKey` without storing it. Rejects
   * with a {@link RemoteVersionsError} (`unauthorized`) when it isn't valid.
   */
  checkAccess(candidateKey?: string): Promise<RemoteVersionsAccess>

  list(
    projectId: string,
    query?: {status?: VersionStatus; cursor?: string; limit?: number},
  ): Promise<{items: RemoteVersionMeta[]; cursor?: string}>
  get(projectId: string, id: string): Promise<RemoteVersion>
  save(projectId: string, input: SaveVersionInput): Promise<RemoteVersionMeta>
  update(
    projectId: string,
    id: string,
    patch: VersionPatch,
  ): Promise<RemoteVersionMeta>
  /** Soft delete: {@link RemoteVersionsProvider.restore} undoes it. */
  remove(projectId: string, id: string): Promise<void>
  restore(projectId: string, id: string): Promise<RemoteVersionMeta>

  /**
   * Asking for a version to be published. Leave it out and Studio has no
   * Request publish button. The answer is the version's `status`.
   */
  readonly requests?: {
    /**
     * Versions of every project that have a request: those still open, and
     * recently answered ones. Studio asks once a minute.
     */
    list(): Promise<RemoteVersionMeta[]>
    create(
      projectId: string,
      id: string,
      input: PublishRequestInput,
    ): Promise<RemoteVersionMeta>
    withdraw(projectId: string, id: string): Promise<RemoteVersionMeta>
  }
}

/**
 * `studio.initialize({remoteVersions})`. `mode` only decides which UI shows:
 * `'remote'` on a deployed site (Save version, Versions, preview), `'dev'`
 * locally (adds Merge…, JSON and the status filters).
 */
export type RemoteVersionsOption = {
  mode: 'remote' | 'dev'
  provider: RemoteVersionsProvider
}

export type RemoteVersionsErrorCode = VersionsErrorCode | 'network' | 'no-key'

export class RemoteVersionsError extends Error {
  constructor(
    readonly code: RemoteVersionsErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'RemoteVersionsError'
  }
}
