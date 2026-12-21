/**
 * Google as a sign-in provider: the authorization URL and the code exchange,
 * used by Studio's popup and by the connector's consent page alike.
 */
import {safeEqual} from '../crypto'

export type GoogleConfig = {clientId: string; clientSecret: string}

/**
 * What Google vouches for. `hd` is the Workspace domain, lowercase; empty for
 * a personal Google account.
 */
export type GoogleProfile = {
  sub: string
  email: string
  name: string
  hd: string
}

export function googleAuthorizeUrl(
  config: GoogleConfig,
  params: {
    redirectUri: string
    state: string
    challenge: string
    nonce: string
  },
): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    // `*`: only Workspace accounts are offered. Which domains belong to an
    // account is decided from the `hd` claim afterwards, not here.
    hd: '*',
    prompt: 'select_account',
    state: params.state,
    nonce: params.nonce,
    code_challenge: params.challenge,
    code_challenge_method: 'S256',
  }).toString()
  return url.href
}

const decodeSegment = (segment: string): Record<string, unknown> => {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

/**
 * Trades Google's code for the person's profile; `undefined` if Google or the
 * token's claims don't check out. The id token comes straight from
 * Google over TLS, so its signature needs no check (OpenID Connect Core
 * 3.1.3.7); its claims do. `hd` is read, never the email's ending: a personal
 * Google account can have any ending.
 */
export async function exchangeGoogleCode(
  config: GoogleConfig,
  params: {
    code: string
    verifier: string
    redirectUri: string
    nonce: string
  },
  now: Date = new Date(),
): Promise<GoogleProfile | undefined> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      code_verifier: params.verifier,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: params.redirectUri,
    }),
  })
  if (!res.ok) return undefined
  const {id_token: idToken} = (await res.json()) as {id_token?: string}
  const segment = idToken?.split('.')[1]
  if (!segment) return undefined
  let claims: Record<string, unknown>
  try {
    claims = decodeSegment(segment)
  } catch {
    return undefined
  }
  const {sub, email, name, hd} = claims
  if (
    claims.aud !== config.clientId ||
    !['https://accounts.google.com', 'accounts.google.com'].includes(
      claims.iss as string,
    ) ||
    typeof claims.exp !== 'number' ||
    claims.exp * 1000 <= now.getTime() ||
    typeof claims.nonce !== 'string' ||
    !safeEqual(claims.nonce, params.nonce) ||
    claims.email_verified !== true ||
    typeof sub !== 'string' ||
    typeof email !== 'string'
  )
    return undefined
  return {
    sub,
    email: email.toLowerCase(),
    name:
      typeof name === 'string' && name.trim() !== ''
        ? name.trim().slice(0, 200)
        : email.split('@')[0],
    hd: typeof hd === 'string' ? hd.toLowerCase() : '',
  }
}
