/**
 * People, how they sign in, what they belong to, their Studio sessions and
 * the audit log. Separate from `VersionsStorage` so a server without sign-in
 * (the self-hosted Node one) needs none of it; D1 is the only backend so far.
 */

/** A person, by Backstage's own id. */
export type PersonRecord = {
  id: string
  name: string
  email: string
  createdAt: string
  /** When Google last showed they hold `email`: their latest sign-in. */
  emailVerifiedAt: string
}

/** A Claude account (an auto-connect assertion's `iss` and `sub`). */
export type ClaudeLinkRecord = {
  issuer: string
  subject: string
  /** The address it came with, lowercase. */
  email: string
  /** Who it is; absent until a Google sign-in after `seenAt` confirms it. */
  personId?: string
  seenAt: string
}

export type MembershipRecord = {
  accountId: string
  personId: string
  role: string
}

/** Someone in an account, with when they joined it. */
export type AccountMember = {
  person: PersonRecord
  role: string
  joinedAt: string
}

/** A Studio sign-in for one site. */
export type StudioSessionRecord = {
  /** The `<sessionId>` part of `bs_user_<sessionId>_<secret>`. */
  id: string
  /** SHA-256 of the secret part, hex. The secret itself is never stored. */
  secretHash: string
  personId: string
  siteId: string
  /** The page origin it was made for. */
  origin: string
  createdAt: string
  expiresAt: string
  revokedAt?: string
}

/** A sign-in in progress, between Studio's popup and Google's answer. */
export type SignInAttemptRecord = {
  id: string
  cookieHash: string
  siteId: string
  origin: string
  /** Studio's own `state`, handed back in the popup's message. */
  state: string
  codeChallenge: string
  googleVerifier: string
  nonce: string
  expiresAt: string
}

/** The one-time code from the popup. Stored by hash. */
export type SignInCodeRecord = {
  hash: string
  personId: string
  siteId: string
  origin: string
  codeChallenge: string
  expiresAt: string
}

export type AuditRecord = {
  at: string
  personId: string
  siteId?: string
  tool: string
  /** `ok`, or the error code. */
  outcome: string
}

export interface IdentityStore {
  findPersonByIdentity(
    provider: string,
    subject: string,
  ): Promise<PersonRecord | undefined>
  getPerson(id: string): Promise<PersonRecord | undefined>
  /**
   * Makes a person and the identity that finds them. Throws
   * {@link StorageConflictError} if the identity already belongs to someone
   * (a sign-in raced another): look it up again.
   */
  createPerson(
    person: PersonRecord,
    identity: {provider: string; subject: string},
  ): Promise<void>
  updatePerson(
    id: string,
    patch: {name: string; email: string; emailVerifiedAt: string},
  ): Promise<void>

  /** The account a verified Workspace domain (lowercase) belongs to. */
  accountForDomain(domain: string): Promise<string | undefined>
  /** Throws {@link StorageConflictError} if the domain is taken. */
  addDomain(domain: string, accountId: string, at: string): Promise<void>
  removeDomain(domain: string, accountId: string): Promise<boolean>
  listDomains(accountId: string): Promise<string[]>

  /** The account that trusts a Claude organisation's issuer URL. */
  accountForIssuer(issuer: string): Promise<string | undefined>
  /** Throws {@link StorageConflictError} if an account already trusts it. */
  addIssuer(issuer: string, accountId: string, at: string): Promise<void>
  removeIssuer(issuer: string, accountId: string): Promise<boolean>
  listIssuers(accountId: string): Promise<string[]>
  /** `true` the first time it's called with this id, `false` after. */
  markAssertionUsed(id: string, expiresAt: string): Promise<boolean>

  /**
   * Who holds this email (lowercase): of everyone who signed in with it, the
   * latest, since a Workspace can give an address to someone new.
   */
  findPersonByEmail(email: string): Promise<PersonRecord | undefined>

  /** The issuer's links that share the subject, the email or the person. */
  findClaudeLinks(
    issuer: string,
    match: {subject: string; email: string; personId: string},
  ): Promise<ClaudeLinkRecord[]>
  /** Adds or replaces it. A person keeps one linked Claude account per issuer. */
  saveClaudeLink(link: ClaudeLinkRecord): Promise<void>
  /**
   * Forgets who holds this email until Google shows it again, so auto-connect
   * needs a fresh sign-in. `false` if no member of the account has it.
   */
  resetClaudeLinks(
    accountId: string,
    email: string,
    at: string,
  ): Promise<boolean>

  /** Does nothing if the person already belongs. */
  addMembership(membership: MembershipRecord, at: string): Promise<void>
  listMemberships(personId: string): Promise<MembershipRecord[]>
  isMember(accountId: string, personId: string): Promise<boolean>
  /**
   * Everyone in the account, by email then person id. Two people can share an
   * email (an address that changed hands), so the person id is what names one.
   */
  listMembers(accountId: string): Promise<AccountMember[]>
  /**
   * Takes the person out of the account and revokes their live Studio sessions
   * for the account's sites, together. Returns the ids of the sessions it
   * revoked, or `undefined` if they weren't a member. Their other accounts
   * are untouched. Signing in again adds the membership back while their
   * Workspace domain is still listed.
   */
  removeMembership(
    accountId: string,
    personId: string,
    at: string,
  ): Promise<{revokedSessionIds: string[]} | undefined>

  createAttempt(attempt: SignInAttemptRecord): Promise<void>
  /** Marks it used and returns it, once; `undefined` if unknown, used or expired. */
  consumeAttempt(
    id: string,
    now: string,
  ): Promise<SignInAttemptRecord | undefined>
  createCode(code: SignInCodeRecord): Promise<void>
  /** Marks it used and returns it, once; `undefined` if unknown, used or expired. */
  consumeCode(hash: string, now: string): Promise<SignInCodeRecord | undefined>

  createSession(session: StudioSessionRecord): Promise<void>
  getSession(id: string): Promise<StudioSessionRecord | undefined>
  /** Sessions not revoked or expired, newest first. */
  listSessions(
    siteId: string,
    now: string,
  ): Promise<Array<StudioSessionRecord & {person: PersonRecord}>>
  /** `false` if there's no such live session. */
  revokeSession(id: string, at: string): Promise<boolean>

  addAudit(record: AuditRecord): Promise<void>
  listAudit(query: {siteId?: string; limit: number}): Promise<AuditRecord[]>
}
