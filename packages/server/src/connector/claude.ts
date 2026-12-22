/**
 * What is particular to Claude: the organisation auto-connect ("Enterprise
 * Managed Auth", https://claude.com/docs/connectors/building/enterprise-managed-auth)
 * and telling whether a person has connected it.
 *
 * With auto-connect, an owner of a Claude organisation turns the connector on
 * for everyone, and Claude sends a signed assertion ("this is Alex, by email, a member
 * of the organisation behind this issuer URL") for a token instead of sending
 * each person through sign-in. It is off until an account trusts an issuer.
 */
import type {
  EmaOptions,
  EmaTrustedIssuer,
  GrantSummary,
  OAuthHelpers,
} from '@cloudflare/workers-oauth-provider'
import {sha256Hex} from '../crypto'
import type {IdentityStore} from '../identity/types'

/**
 * A Claude organisation's issuer URL. They differ only in the path, so it is
 * always compared whole.
 */
const CLAUDE_ISSUER =
  /^https:\/\/identity\.anthropic\.com\/issuers\/[A-Za-z0-9_-]{1,200}$/

export const isClaudeIssuer = (value: unknown): value is string =>
  typeof value === 'string' && CLAUDE_ISSUER.test(value)

/** The issuer's key set address, from its own discovery document. */
async function jwksUriOf(issuer: string): Promise<string | undefined> {
  const res = await fetch(`${issuer}/.well-known/openid-configuration`, {
    redirect: 'manual',
  })
  if (!res.ok) return undefined
  const config = (await res.json()) as {issuer?: unknown; jwks_uri?: unknown}
  return config.issuer === issuer &&
    typeof config.jwks_uri === 'string' &&
    config.jwks_uri.startsWith('https://')
    ? config.jwks_uri
    : undefined
}

/**
 * Auto-connect for the OAuth library, which checks the assertion itself
 * (signature, audience, client, resource, times). Here: whose issuer it is,
 * who the person is, and that it's used once.
 *
 * The person has to exist already, as a member of the account that trusts the
 * issuer, with the email Google verified. Someone who has never signed in to
 * Studio is refused, and Claude offers them its usual Connect button: a person
 * made here would have no Google identity, so Studio's sign-in would make them
 * a second time and the two would never meet.
 */
export function claudeAutoConnect<Env>(
  storeFor: (env: Env) => IdentityStore,
  scope: string,
): EmaOptions<Env> {
  return {
    async trustedIssuers({iss, env}): Promise<EmaTrustedIssuer | null> {
      if (!isClaudeIssuer(iss)) return null
      if (!(await storeFor(env).accountForIssuer(iss))) return null
      const jwksUri = await jwksUriOf(iss)
      return jwksUri
        ? {issuer: iss, jwksUri, algorithms: ['ES256', 'RS256']}
        : null
    },
    async mapClaims({claims, requestedScope, env}) {
      const store = storeFor(env)
      const accountId = await store.accountForIssuer(claims.iss)
      if (!accountId || typeof claims.email !== 'string') return null
      // Not something we ask for; refused if it names another account.
      if (claims.aud_tenant !== undefined && claims.aud_tenant !== accountId)
        return null
      const members = await store.findMembersByEmail(
        accountId,
        claims.email.toLowerCase(),
      )
      if (members.length !== 1) return null
      return {
        userId: members[0].id,
        scope: requestedScope.length > 0 ? requestedScope : [scope],
        // For this account only, whatever else the person belongs to.
        props: {personId: members[0].id, agentName: 'Claude', accountId},
      }
    },
    replayStore: {
      markUsed: async ({issuer, jti, expiresAt, env}) =>
        storeFor(env).markAssertionUsed(
          await sha256Hex(`${issuer}\n${jti}`),
          new Date(expiresAt * 1000).toISOString(),
        ),
    },
  }
}

const hostOf = (url: string | undefined): string | undefined => {
  try {
    return url === undefined ? undefined : new URL(url).hostname
  } catch {
    return undefined
  }
}

/**
 * Whether access went to Claude: by where it was sent, or for auto-connect
 * (no redirect) by the client's metadata address. Never by the app's name,
 * which it picks itself.
 */
function isClaudeGrant(grant: GrantSummary): boolean {
  const host = hostOf(grant.redirectUri) ?? hostOf(grant.clientId)
  return host === 'claude.ai' || host === 'claude.com'
}

/** Whether this person has connected Claude and it can still get in. */
export async function hasConnectedClaude(
  oauth: OAuthHelpers,
  personId: string,
  now: Date,
): Promise<boolean> {
  let cursor: string | undefined
  do {
    const page = await oauth.listUserGrants(personId, {cursor})
    if (
      page.items.some(
        (g) =>
          isClaudeGrant(g) &&
          (g.expiresAt === undefined || g.expiresAt * 1000 > now.getTime()),
      )
    )
      return true
    cursor = page.cursor
  } while (cursor)
  return false
}
