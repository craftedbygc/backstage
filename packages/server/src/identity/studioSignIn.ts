/**
 * Studio's sign-in, as `studioAuthProtocol.ts` describes it: the popup route,
 * Google's callback, and the exchange of the one-time code for a session.
 */
import {
  generateSessionToken,
  randomToken,
  safeEqual,
  sha256Base64Url,
  sha256Hex,
} from '../crypto'
import {originIsAllowed} from '../allowedOrigins'
import {HttpError} from '../httpError'
import {
  STUDIO_SESSION_DAYS,
  STUDIO_SIGN_IN_CODE_TTL_MS,
  STUDIO_SIGN_IN_MESSAGE,
} from '../studioAuthProtocol'
import type {
  StudioPerson,
  StudioSessionResponse,
  StudioSignInMessage,
} from '../studioAuthProtocol'
import type {Directory, SiteRecord} from '../storage/types'
import {exchangeGoogleCode, googleAuthorizeUrl} from './google'
import type {GoogleConfig} from './google'
import {personForGoogle} from './people'
import type {IdentityStore} from './types'

export type StudioSignInOptions = {
  store: IdentityStore
  directory: Directory
  /** Absent: the popup says sign-in isn't set up. */
  google?: GoogleConfig
  /** The path the callback is served at, e.g. `/v1/sign-in/callback`. */
  callbackPath: string
  /**
   * The redirect URI registered with Google for this popup flow. Default:
   * the request's own origin plus `callbackPath`. It must be the Worker's own
   * host, where the popup's cookie lives, not a proxy's.
   */
  redirectUri?: string
  now: () => Date
}

const COOKIE = 'bs_sign_in'
const ATTEMPT_TTL_MS = 10 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const STATE = /^[\w-]{8,200}$/
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/
const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function page(body: string, status: number, headers = new Headers()) {
  headers.set('content-type', 'text/html; charset=utf-8')
  headers.set('cache-control', 'no-store')
  headers.set('referrer-policy', 'no-referrer')
  headers.set('x-content-type-options', 'nosniff')
  return new Response(body, {status, headers})
}

/** A page for failures before the page's origin is known to be trustworthy. */
function errorPage(message: string, status: number, headers?: Headers) {
  headers ??= new Headers()
  headers.set('content-security-policy', "default-src 'none'")
  return page(
    `<!doctype html><meta charset="utf-8"><title>Backstage sign-in</title><p>${escapeHtml(
      message,
    )}</p>`,
    status,
    headers,
  )
}

/**
 * The popup's last page: tells its opener the result, aimed at exactly the
 * origin that was checked against the site's list, never `*`.
 */
function messagePage(
  origin: string,
  message: StudioSignInMessage,
  headers: Headers,
  text: string,
) {
  const nonce = randomToken(16)
  headers.set(
    'content-security-policy',
    `default-src 'none'; script-src 'nonce-${nonce}'`,
  )
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c')
  return page(
    `<!doctype html><meta charset="utf-8"><title>Backstage sign-in</title><p>${escapeHtml(
      text,
    )}</p><script nonce="${nonce}">if(window.opener){window.opener.postMessage(${json(
      message,
    )},${json(origin)})}window.close()</script>`,
    200,
    headers,
  )
}

const redirect = (location: string, headers: Headers) => {
  headers.set('location', location)
  headers.set('cache-control', 'no-store')
  return new Response(null, {status: 302, headers})
}

function cookieValue(request: Request): string | undefined {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === COOKIE) return rest.join('=')
  }
  return undefined
}

export function createStudioSignIn(options: StudioSignInOptions) {
  const {store, directory, google, now} = options

  const redirectUriFor = (request: Request) =>
    options.redirectUri ?? new URL(request.url).origin + options.callbackPath

  const cookie = (request: Request, value: string, maxAge: number) =>
    `${COOKIE}=${value}; Path=${options.callbackPath.replace(
      /\/[^/]*$/,
      '',
    )}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${
      new URL(request.url).protocol === 'https:' ? '; Secure' : ''
    }`

  /** `undefined` unless `origin` is one the site lists. */
  function allowedSite(
    site: SiteRecord | undefined,
    origin: string | null,
  ): SiteRecord | undefined {
    return site && origin && originIsAllowed(site.allowedOrigins, origin)
      ? site
      : undefined
  }

  return {
    /** `GET /v1/sites/<siteId>/sign-in`: the popup. */
    async start(request: Request, siteId: string): Promise<Response> {
      const params = new URL(request.url).searchParams
      const origin = params.get('origin')
      const state = params.get('state') ?? ''
      const challenge = params.get('code_challenge') ?? ''
      const method = params.get('code_challenge_method')
      const site = allowedSite(await directory.getSite(siteId), origin)
      // Answered as text: without a trusted origin there's nobody to tell.
      if (!site || !origin)
        return errorPage(
          'This page is not allowed to sign in to Backstage for this site.',
          403,
        )
      if (
        !STATE.test(state) ||
        !CHALLENGE.test(challenge) ||
        (method !== null && method !== 'S256')
      )
        return errorPage('The sign-in link is not valid.', 400)

      const headers = new Headers()
      if (!google)
        return messagePage(
          origin,
          {type: STUDIO_SIGN_IN_MESSAGE, state, ok: false, error: 'failed'},
          headers,
          'Sign-in is not set up on this server.',
        )

      const attemptId = randomToken(16)
      const cookieSecret = randomToken(24)
      const verifier = randomToken(32)
      const nonce = randomToken(16)
      await store.createAttempt({
        id: attemptId,
        cookieHash: await sha256Hex(cookieSecret),
        siteId: site.id,
        origin,
        state,
        codeChallenge: challenge,
        googleVerifier: verifier,
        nonce,
        expiresAt: new Date(now().getTime() + ATTEMPT_TTL_MS).toISOString(),
      })
      headers.append('set-cookie', cookie(request, cookieSecret, 600))
      return redirect(
        googleAuthorizeUrl(google, {
          redirectUri: redirectUriFor(request),
          state: attemptId,
          challenge: await sha256Base64Url(verifier),
          nonce,
        }),
        headers,
      )
    },

    /** Google's redirect back to the popup. */
    async callback(request: Request): Promise<Response> {
      const params = new URL(request.url).searchParams
      const at = now()
      const attempt = await store.consumeAttempt(
        params.get('state') ?? '',
        at.toISOString(),
      )
      const clear = () => {
        const headers = new Headers()
        headers.append('set-cookie', cookie(request, '', 0))
        return headers
      }
      const secret = cookieValue(request)
      if (
        !attempt ||
        !secret ||
        !safeEqual(await sha256Hex(secret), attempt.cookieHash)
      )
        return errorPage(
          'This sign-in has expired or was already used. Close this window and try again.',
          400,
          clear(),
        )

      const {origin, state} = attempt
      const done = (
        result:
          | {ok: true; code: string}
          | {ok: false; error: 'cancelled' | 'no-access' | 'failed'},
        text: string,
      ) =>
        messagePage(
          origin,
          {type: STUDIO_SIGN_IN_MESSAGE, state, ...result},
          clear(),
          text,
        )
      const failed = (error: 'cancelled' | 'no-access' | 'failed') =>
        done(
          {ok: false, error},
          error === 'no-access'
            ? 'This Google account does not have access to this site.'
            : error === 'cancelled'
            ? 'Sign-in was cancelled.'
            : 'Sign-in failed.',
        )

      const code = params.get('code')
      if (params.get('error') === 'access_denied') return failed('cancelled')
      if (!code || !google) return failed('failed')

      try {
        const profile = await exchangeGoogleCode(
          google,
          {
            code,
            verifier: attempt.googleVerifier,
            redirectUri: redirectUriFor(request),
            nonce: attempt.nonce,
          },
          at,
        )
        if (!profile) return failed('failed')
        const site = await directory.getSite(attempt.siteId)
        if (!site) return failed('failed')
        const person = await personForGoogle(store, profile, at.toISOString())
        if (!person || !(await store.isMember(site.accountId, person.id)))
          return failed('no-access')

        const oneTime = randomToken(32)
        await store.createCode({
          hash: await sha256Hex(oneTime),
          personId: person.id,
          siteId: site.id,
          origin,
          codeChallenge: attempt.codeChallenge,
          expiresAt: new Date(
            at.getTime() + STUDIO_SIGN_IN_CODE_TTL_MS,
          ).toISOString(),
        })
        return done(
          {ok: true, code: oneTime},
          'Signed in. You can close this window.',
        )
      } catch {
        return failed('failed')
      }
    },

    /** `POST /v1/sites/<siteId>/session`: the code and verifier for a session. */
    async exchange(
      request: Request,
      siteId: string,
      body: Record<string, unknown>,
    ): Promise<StudioSessionResponse> {
      const {code, codeVerifier} = body
      if (
        typeof code !== 'string' ||
        code.length > 200 ||
        typeof codeVerifier !== 'string' ||
        !VERIFIER.test(codeVerifier)
      )
        throw new HttpError(
          400,
          'bad-request',
          'Send `{code, codeVerifier}` from the sign-in.',
        )
      const origin = request.headers.get('origin')
      if (!origin)
        throw new HttpError(400, 'bad-request', 'Send this from a page.')
      const at = now()
      const stored = await store.consumeCode(
        await sha256Hex(code),
        at.toISOString(),
      )
      const unauthorized = () =>
        new HttpError(
          401,
          'unauthorized',
          'The sign-in code is not recognised, has expired or was already used.',
        )
      if (!stored) throw unauthorized()
      // The code is spent now, whatever happens next.
      if (stored.origin !== origin || stored.siteId !== siteId)
        throw new HttpError(
          403,
          'forbidden',
          'That sign-in code was made for another page.',
        )
      if (!safeEqual(await sha256Base64Url(codeVerifier), stored.codeChallenge))
        throw unauthorized()

      const site = await directory.getSite(siteId)
      const person = await store.getPerson(stored.personId)
      if (
        !site ||
        !person ||
        !originIsAllowed(site.allowedOrigins, origin) ||
        !(await store.isMember(site.accountId, person.id))
      )
        throw new HttpError(403, 'forbidden', 'No access to this site.')

      const {id, secret, token} = generateSessionToken()
      const expiresAt = new Date(
        at.getTime() + STUDIO_SESSION_DAYS * DAY_MS,
      ).toISOString()
      await store.createSession({
        id,
        secretHash: await sha256Hex(secret),
        personId: person.id,
        siteId,
        origin,
        createdAt: at.toISOString(),
        expiresAt,
      })
      return {ok: true, session: token, expiresAt, person: studioPerson(person)}
    },
  }
}

export const studioPerson = (p: {
  id: string
  name: string
  email: string
}): StudioPerson => ({id: p.id, name: p.name, email: p.email})
