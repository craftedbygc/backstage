import type {
  DevServerError,
  DevServerHealth,
} from '@unseenco/backstage-shared/devServerProtocol'
import type {VersionsErrorCode} from '@unseenco/backstage-shared/versionsProtocol'
import {
  devServerRequestHeaders,
  fetchWithTimeout,
  localVersionsUrl,
} from '@unseenco/backstage/studio/devServer/devServerClient'
import type {
  RemoteVersion,
  RemoteVersionMeta,
  RemoteVersionsProvider,
} from './types'
import {RemoteVersionsError} from './types'

const ERROR_CODES: Partial<Record<DevServerError['error'], VersionsErrorCode>> =
  {
    'bad-request': 'bad-request',
    forbidden: 'forbidden',
    'not-found': 'not-found',
    'unknown-project': 'not-found',
    'too-large': 'too-large',
  }

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const url = localVersionsUrl.get()
  if (!url) {
    throw new RemoteVersionsError('network', 'No dev server is connected.')
  }
  let res: Response
  try {
    res = await fetchWithTimeout(
      `${url}${path}`,
      {
        method,
        cache: 'no-store',
        headers: devServerRequestHeaders(
          body === undefined ? {} : {'content-type': 'application/json'},
        ),
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      15000,
    )
  } catch {
    throw new RemoteVersionsError(
      'network',
      'The dev server isn’t answering. Versions on this computer come back when it runs again.',
    )
  }
  const json = (await res.json().catch(() => undefined)) as
    (T & {ok: true}) | DevServerError | undefined
  if (res.ok && json?.ok) return json
  const error = json && !json.ok ? json : undefined
  throw new RemoteVersionsError(
    (error && ERROR_CODES[error.error]) ?? 'server',
    error?.message ?? `The dev server answered ${res.status}.`,
    res.status,
  )
}

const project = (projectId: string) =>
  `/versions/${encodeURIComponent(projectId)}`
const version = (projectId: string, id: string) =>
  `${project(projectId)}/${encodeURIComponent(id)}`

type OneVersion = {version: RemoteVersionMeta}

/** Versions kept on this computer, as files the dev server writes. */
export const localVersionsProvider: RemoteVersionsProvider = {
  site: '',
  async checkAccess() {
    await request<DevServerHealth>('GET', '/health')
    return {site: {id: '', name: 'This computer'}}
  },
  async list(projectId, query = {}) {
    const {items} = await request<{items: RemoteVersionMeta[]}>(
      'GET',
      project(projectId),
    )
    return {
      items: query.status
        ? items.filter((v) => v.status === query.status)
        : items,
    }
  },
  async get(projectId, id) {
    return (
      await request<{version: RemoteVersion}>('GET', version(projectId, id))
    ).version
  },
  async save(projectId, input) {
    return (await request<OneVersion>('POST', project(projectId), input))
      .version
  },
  async update(projectId, id, patch) {
    return (await request<OneVersion>('PATCH', version(projectId, id), patch))
      .version
  },
  async remove(projectId, id) {
    await request('DELETE', version(projectId, id))
  },
  async restore(projectId, id) {
    return (
      await request<OneVersion>('POST', `${version(projectId, id)}/restore`)
    ).version
  },
}
