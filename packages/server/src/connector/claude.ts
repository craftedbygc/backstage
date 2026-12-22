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
import type {IdentityStore, PersonRecord} from '../identity/types'
import {STUDIO_SESSION_DAYS} from '../studioAuthProtocol'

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
 * How recent a person's Google sign-in must be for a Claude account not seen
 * before to be taken as them by email alone. As long as a Studio session, so
 * nobody signed in to Studio has to do it again.
 */
const FIRST_MATCH_MS = STUDIO_SESSION_DAYS * 24 * 60 * 60 * 1000

/**
 * Who a Claude account is, or why it can't be told.
 *
 * Claude says to match by email (its `sub` is "opaque and optional to store"),
 * but an address can be given to someone new, whose Claude would then get the
 * last holder's access. So the match is remembered against `sub`, and Google
 * settles any doubt: when a different Claude account turns up with the
 * address, it waits until someone signs in with that address at Google, and is
 * then that person. A `sub` that changed for the same person costs them one
 * sign-in, nothing more.
 */
async function personForClaude(
  store: IdentityStore,
  claims: {iss: string; sub: string; email: string},
  accountId: string,
  now: Date,
): Promise<PersonRecord | {refused: string}> {
  const {iss: issuer, sub: subject, email} = claims
  const person = await store.findPersonByEmail(email)
  if (!person || !(await store.isMember(accountId, person.id)))
    return {
      refused:
        'Nobody in this Backstage account uses this email address. Sign in to Backstage Studio with it once, then try again.',
    }
  const links = await store.findClaudeLinks(issuer, {
    subject,
    email,
    personId: person.id,
  })
  const link = links.find((l) => l.subject === subject && l.email === email)
  if (link?.personId === person.id) return person
  const confirmed = link
    ? person.emailVerifiedAt > link.seenAt
    : links.length === 0 &&
      Date.parse(person.emailVerifiedAt) > now.getTime() - FIRST_MATCH_MS
  const seenAt = link?.seenAt ?? now.toISOString()
  if (confirmed) {
    await store.saveClaudeLink({
      issuer,
      subject,
      email,
      personId: person.id,
      seenAt,
    })
    return person
  }
  if (!link) await store.saveClaudeLink({issuer, subject, email, seenAt})
  return {
    refused:
      'Backstage has to check who uses this email address now. Sign in to Backstage Studio with it again, then try again.',
  }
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
  depsFor: (env: Env) => {store: IdentityStore; now?: () => Date},
  scope: string,
  /** Told why, since the library's own answer doesn't say. */
  onRefused: (request: Request, why: string) => void,
): EmaOptions<Env> {
  return {
    async trustedIssuers({iss, env}): Promise<EmaTrustedIssuer | null> {
      if (!isClaudeIssuer(iss)) return null
      if (!(await depsFor(env).store.accountForIssuer(iss))) return null
      const jwksUri = await jwksUriOf(iss)
      return jwksUri
        ? {issuer: iss, jwksUri, algorithms: ['ES256', 'RS256']}
        : null
    },
    async mapClaims({claims, requestedScope, request, env}) {
      const {store, now = () => new Date()} = depsFor(env)
      const accountId = await store.accountForIssuer(claims.iss)
      if (!accountId || typeof claims.email !== 'string') return null
      // Not something we ask for; refused if it names another account.
      if (claims.aud_tenant !== undefined && claims.aud_tenant !== accountId)
        return null
      const person = await personForClaude(
        store,
        {iss: claims.iss, sub: claims.sub, email: claims.email.toLowerCase()},
        accountId,
        now(),
      )
      if ('refused' in person) {
        onRefused(request, person.refused)
        return null
      }
      return {
        userId: person.id,
        scope: requestedScope.length > 0 ? requestedScope : [scope],
        // For this account only, whatever else the person belongs to.
        props: {personId: person.id, agentName: 'Claude', accountId},
        metadata: {accountId},
      }
    },
    replayStore: {
      markUsed: async ({issuer, jti, expiresAt, env}) =>
        depsFor(env).store.markAssertionUsed(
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

/** The one account a grant reaches, if it doesn't reach all of the person's. */
const accountOf = (grant: GrantSummary): unknown =>
  (grant.metadata as {accountId?: unknown} | undefined)?.accountId

/** Whether this person has connected Claude and it can get in to the account. */
export async function hasConnectedClaude(
  oauth: OAuthHelpers,
  personId: string,
  accountId: string,
  now: Date,
): Promise<boolean> {
  let cursor: string | undefined
  do {
    const page = await oauth.listUserGrants(personId, {cursor})
    if (
      page.items.some(
        (g) =>
          isClaudeGrant(g) &&
          (accountOf(g) ?? accountId) === accountId &&
          (g.expiresAt === undefined || g.expiresAt * 1000 > now.getTime()),
      )
    )
      return true
    cursor = page.cursor
  } while (cursor)
  return false
}
