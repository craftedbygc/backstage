import type {
  PublishRequestList,
  RemoteVersion,
  RemoteVersionMeta,
  SiteInfo,
  VersionList,
  VersionsError,
} from '@unseenco/backstage-shared/versionsProtocol'
import {DEFAULT_VERSIONS_ENDPOINT} from '@unseenco/backstage-shared/versionsProtocol'
import {readStoredKey, writeStoredKey} from './accessKey'
import {createStudioSignIn} from './signIn'
import type {RemoteVersionsProvider} from './types'
import {RemoteVersionsError} from './types'

/** Unseen's hosted versions server, used when no `endpoint` is given. */
export {DEFAULT_VERSIONS_ENDPOINT}

export type HttpVersionsProviderOptions = {
  /**
   * The versions server's API root, including `/v1`. Set it when you host
   * the server yourself, e.g. `https://versions.example.com/v1`.
   *
   * Default: {@link DEFAULT_VERSIONS_ENDPOINT}
   */
  endpoint?: string
  /** Site id, as created with the admin API. */
  site: string
  /**
   * A key for local dev, from a git-ignored env file (for example
   * `import.meta.env.VITE_BACKSTAGE_KEY`). Never put a key in a build.
   */
  devKey?: string
  /** For tests. Default: the global `fetch`. */
  fetch?: typeof fetch
}

/** A {@link RemoteVersionsProvider} for the Backstage versions server. */
export function httpVersionsProvider(
  options: HttpVersionsProviderOptions,
): RemoteVersionsProvider {
  const endpoint = (options.endpoint ?? DEFAULT_VERSIONS_ENDPOINT).replace(
    /\/+$/,
    '',
  )
  const site = options.site
  const storageId = `${endpoint}#${site}`
  const doFetch: typeof fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init))

  // A dev key wins over a stored one, so a fresh .env.local takes effect.
  let key: string | undefined = options.devKey || readStoredKey(storageId)
  const signIn = createStudioSignIn({
    endpoint,
    site,
    storageId,
    fetch: doFetch,
  })

  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
    keyOverride?: string,
  ): Promise<T> {
    // A signed-in person's session is what the server knows them by; a key
    // being tried (`keyOverride`) is checked as it is.
    const useKey = keyOverride ?? signIn.session() ?? key
    if (!useKey)
      throw new RemoteVersionsError('no-key', 'This needs a site access key.')
    let res: Response
    try {
      res = await doFetch(`${endpoint}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${useKey}`,
          ...(body === undefined ? {} : {'content-type': 'application/json'}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch (e) {
      throw new RemoteVersionsError(
        'network',
        `Couldn't reach the versions server at ${endpoint}: ${
          (e as Error).message
        }`,
      )
    }
    let json: unknown
    try {
      json = await res.json()
    } catch {
      throw new RemoteVersionsError(
        'server',
        `The versions server answered ${res.status} without JSON.`,
        res.status,
      )
    }
    if (!res.ok || (json as {ok?: boolean}).ok !== true) {
      const err = json as Partial<VersionsError>
      throw new RemoteVersionsError(
        err.error ?? 'server',
        err.message ?? `The versions server answered ${res.status}.`,
        res.status,
      )
    }
    return json as T
  }

  /**
   * `request()` for changing a version. The server lets a signed-in person
   * change only their own; a key they also hold may change any, so it's tried
   * when the session is refused.
   */
  async function change<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    try {
      return await request<T>(method, path, body)
    } catch (refused) {
      if (
        !(refused instanceof RemoteVersionsError) ||
        refused.code !== 'forbidden' ||
        !signIn.session() ||
        !key
      )
        throw refused
      try {
        return await request<T>(method, path, body, key)
      } catch (e) {
        if (!(e instanceof RemoteVersionsError) || e.code !== 'unauthorized')
          throw e
        // The key was revoked. The session is fine, so don't report a 401,
        // which would sign the person out.
        setKey(undefined)
        throw refused
      }
    }
  }

  function setKey(value: string | undefined) {
    key = value || undefined
    writeStoredKey(storageId, key)
  }

  const project = (projectId: string) =>
    `/sites/${encodeURIComponent(site)}/projects/${encodeURIComponent(
      projectId,
    )}/versions`

  return {
    site,
    signIn,
    accessKey: {
      has: () => !!key,
      set: setKey,
    },
    async checkAccess(candidateKey) {
      const res = await request<SiteInfo>(
        'GET',
        `/sites/${encodeURIComponent(site)}`,
        undefined,
        candidateKey,
      )
      // A session has no key: the server may leave `key` out.
      return {
        site: res.site,
        ...(res.key ? {key: {id: res.key.id, name: res.key.name}} : {}),
        agents: res.mcpEnabled === true,
        ...(res.claude === 'connected' || res.claude === 'automatic'
          ? {claude: res.claude}
          : {}),
      }
    },
    async list(projectId, query = {}) {
      const params = new URLSearchParams()
      if (query.status) params.set('status', query.status)
      if (query.cursor) params.set('cursor', query.cursor)
      if (query.limit) params.set('limit', String(query.limit))
      const qs = params.toString()
      const res = await request<VersionList>(
        'GET',
        `${project(projectId)}${qs ? `?${qs}` : ''}`,
      )
      return res.cursor
        ? {items: res.items, cursor: res.cursor}
        : {items: res.items}
    },
    async get(projectId, id) {
      const res = await request<{version: RemoteVersion}>(
        'GET',
        `${project(projectId)}/${encodeURIComponent(id)}`,
      )
      return res.version
    },
    async save(projectId, input) {
      const res = await request<{version: RemoteVersionMeta}>(
        'POST',
        project(projectId),
        input,
      )
      return res.version
    },
    async update(projectId, id, patch) {
      const res = await change<{version: RemoteVersionMeta}>(
        'PATCH',
        `${project(projectId)}/${encodeURIComponent(id)}`,
        patch,
      )
      return res.version
    },
    async remove(projectId, id) {
      await change('DELETE', `${project(projectId)}/${encodeURIComponent(id)}`)
    },
    async restore(projectId, id) {
      const res = await change<{version: RemoteVersionMeta}>(
        'POST',
        `${project(projectId)}/${encodeURIComponent(id)}/restore`,
      )
      return res.version
    },
    requests: {
      async list() {
        const res = await request<PublishRequestList>(
          'GET',
          `/sites/${encodeURIComponent(site)}/requests`,
        )
        return res.items
      },
      async create(projectId, id, input) {
        const res = await request<{version: RemoteVersionMeta}>(
          'POST',
          `${project(projectId)}/${encodeURIComponent(id)}/request`,
          input,
        )
        return res.version
      },
      async withdraw(projectId, id) {
        const res = await change<{version: RemoteVersionMeta}>(
          'DELETE',
          `${project(projectId)}/${encodeURIComponent(id)}/request`,
        )
        return res.version
      },
    },
  }
}
