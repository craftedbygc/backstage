// Studio's copy is `backstage/shared/src/studioAuthProtocol.ts` (this package can't
// import the private shared package at runtime). Edit that one, then copy it
// below this comment; `relayProtocol.test.ts` keeps them equal.

/**
 * How a person signs in to Studio on a remote site, so the server knows whose
 * tab it is and who saves a version. The shared site key stays as the
 * fallback for people without an account.
 *
 * 1. Studio makes a `state` and a PKCE verifier, and opens a popup at
 *    `<server>/v1/sites/<siteId>/sign-in?origin=…&state=…&code_challenge=…`
 *    from the person's click.
 * 2. The server refuses unless `origin` is in the site's `allowedOrigins`. A
 *    site with no origins listed can't use sign-in: any page could collect
 *    sessions for it. Then it signs the person in (Google for now) and checks
 *    that they belong to the site's account.
 * 3. The popup posts a `StudioSignInMessage` to its opener with `origin` as the
 *    exact target, never `*`, and closes. It carries a one-time code, not the
 *    session.
 * 4. Studio checks the message's `origin` and `state`, then exchanges the code
 *    and verifier at `POST /v1/sites/<siteId>/session`. The server checks that
 *    the request's `Origin` is the one the code was made for.
 *
 * The session is sent like a site key (`authorization: Bearer …`, and in the
 * relay's subprotocols) and allows the same things, for that one site.
 * `DELETE /v1/sites/<siteId>/session` signs out.
 */

/** Studio sessions: `bs_user_<sessionId>_<secret>`. One person, one site. */
export const STUDIO_SESSION_PREFIX = 'bs_user_'

/** Then the person signs in again. */
export const STUDIO_SESSION_DAYS = 30

/** The one-time code works for this long. */
export const STUDIO_SIGN_IN_CODE_TTL_MS = 60_000

/** `type` of the popup's message, to tell it from the page's own messages. */
export const STUDIO_SIGN_IN_MESSAGE = 'backstage-sign-in'

export type StudioSignInMessage = {
  type: typeof STUDIO_SIGN_IN_MESSAGE
  state: string
} & (
  | {ok: true; code: string}
  | {
      ok: false
      /**
       * `cancelled`: the person closed or declined the sign-in page.
       * `no-access`: signed in, but not a member of the site's account.
       */
      error: 'cancelled' | 'no-access' | 'failed'
    }
)

/** Who is signed in. `id` is Backstage's own, never the sign-in provider's. */
export type StudioPerson = {id: string; name: string; email: string}

/** Body of `POST /v1/sites/<siteId>/session`. */
export type StudioSessionRequest = {code: string; codeVerifier: string}

export type StudioSessionResponse = {
  ok: true
  session: string
  /** ISO date. */
  expiresAt: string
  person: StudioPerson
}
