/**
 * A small client for the admin API (`/v1/admin/…`), used by the
 * `backstage-versions` CLI against a deployed server.
 */
type Fetch = (input: string, init?: RequestInit) => Promise<Response>

export type AdminClientOptions = {
  /** The API base, ending in `/v1`, e.g. `https://versions.example.com/v1`. */
  server: string
  /** An admin key (`bs_admin_…`), or the root key for account calls. */
  key: string
  fetch?: Fetch
}

export type AdminSite = {
  id: string
  accountId: string
  name: string
  allowedOrigins?: string[]
  /** Agents may reach this site's open Studio tabs. */
  mcpEnabled?: boolean
  createdAt: string
  updatedAt: string
}

export type AdminKey = {
  id: string
  kind: 'site' | 'admin'
  accountId: string
  siteId?: string
  name: string
  createdAt: string
  revokedAt?: string
  isDefault?: boolean
}

/** A key as issued: the only time its secret is shown. */
export type IssuedKey = {id: string; name: string; key: string}

export type AccountMemberInfo = {
  personId: string
  name: string
  email: string
  role: string
  joinedAt: string
}

/**
 * The member a CLI argument names: a person id (`p_…`), or an email. An email
 * can belong to several people (the address was reused), so it only names
 * one when exactly one member has it; otherwise the matches come back and the
 * caller picks by person id.
 */
export function pickMember(
  members: AccountMemberInfo[],
  who: string,
):
  | {member: AccountMemberInfo; matches?: undefined}
  | {member?: undefined; matches: AccountMemberInfo[]} {
  const wanted = who.trim().toLowerCase()
  const matches = members.filter(
    (m) =>
      m.personId === who.trim() ||
      (wanted.includes('@') && m.email.toLowerCase() === wanted),
  )
  return matches.length === 1 ? {member: matches[0]} : {matches}
}

export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'AdminApiError'
  }
}

export function adminClient(options: AdminClientOptions) {
  const base = options.server.replace(/\/+$/, '')
  const doFetch: Fetch = options.fetch ?? ((input, init) => fetch(input, init))

  async function call<T>(method: string, path: string, body?: unknown) {
    const res = await doFetch(base + path, {
      method,
      headers: {
        authorization: `Bearer ${options.key}`,
        ...(body === undefined ? {} : {'content-type': 'application/json'}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    let json: any
    try {
      json = await res.json()
    } catch {
      throw new AdminApiError(
        res.status,
        'server',
        `${method} ${path}: ${res.status} with a body that isn't JSON. Is ${base} the API base (ending in /v1)?`,
      )
    }
    if (!res.ok || !json?.ok)
      throw new AdminApiError(
        res.status,
        json?.error ?? 'server',
        json?.message ?? `${method} ${path} failed with ${res.status}.`,
      )
    return json as T
  }

  const site = (id: string) => `/admin/sites/${encodeURIComponent(id)}`

  return {
    /** Root key only. Returns the account's first admin key. */
    createAccount: (id: string, name?: string) =>
      call<{account: {id: string; name: string}; adminKey: IssuedKey}>(
        'POST',
        '/admin/accounts',
        {id, name},
      ),
    /** Root key only: members of an account are people from these Workspace domains. */
    addAccountDomain: (accountId: string, domain: string) =>
      call<{domain: string}>(
        'POST',
        `/admin/accounts/${encodeURIComponent(accountId)}/domains`,
        {domain},
      ),
    listAccountDomains: async (accountId: string) =>
      (
        await call<{domains: string[]}>(
          'GET',
          `/admin/accounts/${encodeURIComponent(accountId)}/domains`,
        )
      ).domains,
    removeAccountDomain: (accountId: string, domain: string) =>
      call(
        'DELETE',
        `/admin/accounts/${encodeURIComponent(
          accountId,
        )}/domains/${encodeURIComponent(domain)}`,
      ),
    /** Root key only: a Claude organisation that may connect this account's people. */
    addAccountIssuer: (accountId: string, issuer: string) =>
      call<{issuer: string}>(
        'POST',
        `/admin/accounts/${encodeURIComponent(accountId)}/issuers`,
        {issuer},
      ),
    listAccountIssuers: async (accountId: string) =>
      (
        await call<{issuers: string[]}>(
          'GET',
          `/admin/accounts/${encodeURIComponent(accountId)}/issuers`,
        )
      ).issuers,
    removeAccountIssuer: (accountId: string, issuer: string) =>
      call(
        'DELETE',
        `/admin/accounts/${encodeURIComponent(
          accountId,
        )}/issuers/${encodeURIComponent(issuer)}`,
      ),
    /** Root key only: an address changed hands; its next sign-in decides whose it is. */
    resetClaudeLinks: (accountId: string, email: string) =>
      call(
        'DELETE',
        `/admin/accounts/${encodeURIComponent(
          accountId,
        )}/claude-links/${encodeURIComponent(email)}`,
      ),
    /** Root key only: everyone in the account. Two can share an email. */
    listAccountMembers: async (accountId: string) =>
      (
        await call<{members: AccountMemberInfo[]}>(
          'GET',
          `/admin/accounts/${encodeURIComponent(accountId)}/members`,
        )
      ).members,
    /**
     * Root key only: takes the person out of the account and ends their
     * Studio sessions for its sites. `rejoinsThrough` is the Workspace domain
     * that lets them back in the next time they sign in, if it's still listed.
     */
    removeAccountMember: (accountId: string, personId: string) =>
      call<{
        removed: {personId: string; name: string; email: string}
        sessionsEnded: number
        rejoinsThrough: string | null
      }>(
        'DELETE',
        `/admin/accounts/${encodeURIComponent(
          accountId,
        )}/members/${encodeURIComponent(personId)}`,
      ),
    listSites: async () =>
      (await call<{sites: AdminSite[]}>('GET', '/admin/sites')).sites,
    /** The site, and its default key when the server has a key secret. */
    createSite: (
      id: string,
      opts: {name?: string; allowedOrigins?: string[]} = {},
    ) =>
      call<{site: AdminSite; defaultKey?: IssuedKey}>('POST', '/admin/sites', {
        id,
        name: opts.name,
        allowedOrigins: opts.allowedOrigins,
      }),
    updateSite: async (
      id: string,
      patch: {name?: string; allowedOrigins?: string[]; mcpEnabled?: boolean},
    ) => (await call<{site: AdminSite}>('PATCH', site(id), patch)).site,
    defaultKey: async (siteId: string) =>
      (await call<{key: IssuedKey}>('GET', `${site(siteId)}/default-key`)).key,
    rotateDefaultKey: async (siteId: string) =>
      (await call<{key: IssuedKey}>('POST', `${site(siteId)}/default-key`)).key,
    listKeys: async (siteId: string) =>
      (await call<{keys: AdminKey[]}>('GET', `${site(siteId)}/keys`)).keys,
    createKey: async (siteId: string, name: string) =>
      (await call<{key: IssuedKey}>('POST', `${site(siteId)}/keys`, {name}))
        .key,
    revokeKey: async (siteId: string, keyId: string) =>
      (
        await call<{key: AdminKey}>(
          'DELETE',
          `${site(siteId)}/keys/${encodeURIComponent(keyId)}`,
        )
      ).key,
  }
}

export type AdminClient = ReturnType<typeof adminClient>
