/**
 * {@link IdentityStore} on D1, with the tables from
 * `migrations/0003_identity.sql` and `0004_claude_auto_connect.sql`.
 */
import type {D1DatabaseLike} from '../storage/cloudflare'
import {StorageConflictError} from '../storage/types'
import type {
  AccountMember,
  AuditRecord,
  ClaudeLinkRecord,
  IdentityStore,
  MembershipRecord,
  PersonRecord,
  SignInAttemptRecord,
  SignInCodeRecord,
  StudioSessionRecord,
} from './types'

type PersonRow = {
  id: string
  name: string
  email: string
  created_at: string
  email_verified_at: string | null
}

type ClaudeLinkRow = {
  issuer: string
  subject: string
  email: string
  person_id: string | null
  seen_at: string
}

type SessionRow = {
  id: string
  secret_hash: string
  person_id: string
  site_id: string
  origin: string
  created_at: string
  expires_at: string
  revoked_at: string | null
}

const person = (r: PersonRow): PersonRecord => ({
  id: r.id,
  name: r.name,
  email: r.email,
  createdAt: r.created_at,
  // Making a person takes a sign-in too.
  emailVerifiedAt: r.email_verified_at ?? r.created_at,
})

const claudeLink = (r: ClaudeLinkRow): ClaudeLinkRecord => ({
  issuer: r.issuer,
  subject: r.subject,
  email: r.email,
  ...(r.person_id === null ? {} : {personId: r.person_id}),
  seenAt: r.seen_at,
})

const session = (r: SessionRow): StudioSessionRecord => ({
  id: r.id,
  secretHash: r.secret_hash,
  personId: r.person_id,
  siteId: r.site_id,
  origin: r.origin,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
  ...(r.revoked_at === null ? {} : {revokedAt: r.revoked_at}),
})

type D1Value = string | number | null

export function d1Identity(db: D1DatabaseLike): IdentityStore {
  const run = (sql: string, ...values: D1Value[]) =>
    db
      .prepare(sql)
      .bind(...values)
      .run()

  /** Deletes what expired an hour ago, so the short-lived tables stay small. */
  const sweep = (table: string) =>
    run(
      `DELETE FROM ${table} WHERE expires_at < ?`,
      new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    )

  return {
    async findPersonByIdentity(provider, subject) {
      const row = await db
        .prepare(
          'SELECT p.* FROM identities i JOIN people p ON p.id = i.person_id WHERE i.provider = ? AND i.subject = ?',
        )
        .bind(provider, subject)
        .first<PersonRow>()
      return row ? person(row) : undefined
    },
    async getPerson(id) {
      const row = await db
        .prepare('SELECT * FROM people WHERE id = ?')
        .bind(id)
        .first<PersonRow>()
      return row ? person(row) : undefined
    },
    async createPerson(p, identity) {
      const exists = await db
        .prepare(
          'SELECT 1 AS x FROM identities WHERE provider = ? AND subject = ?',
        )
        .bind(identity.provider, identity.subject)
        .first()
      if (exists) throw new StorageConflictError('Identity exists')
      try {
        await db.batch([
          db
            .prepare(
              'INSERT INTO people (id, name, email, created_at, email_verified_at) VALUES (?, ?, ?, ?, ?)',
            )
            .bind(p.id, p.name, p.email, p.createdAt, p.emailVerifiedAt),
          db
            .prepare(
              'INSERT INTO identities (provider, subject, person_id, created_at) VALUES (?, ?, ?, ?)',
            )
            .bind(identity.provider, identity.subject, p.id, p.createdAt),
        ])
      } catch {
        // The primary key refused a second identity: a sign-in raced this one.
        throw new StorageConflictError('Identity exists')
      }
    },
    async updatePerson(id, patch) {
      await run(
        'UPDATE people SET name = ?, email = ?, email_verified_at = ? WHERE id = ?',
        patch.name,
        patch.email,
        patch.emailVerifiedAt,
        id,
      )
    },

    async accountForDomain(domain) {
      const row = await db
        .prepare('SELECT account_id FROM account_domains WHERE domain = ?')
        .bind(domain)
        .first<{account_id: string}>()
      return row?.account_id
    },
    async addDomain(domain, accountId, at) {
      const result = await run(
        'INSERT INTO account_domains (domain, account_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
        domain,
        accountId,
        at,
      )
      if (result.meta.changes === 0)
        throw new StorageConflictError(`Domain ${domain} exists`)
    },
    async removeDomain(domain, accountId) {
      const result = await run(
        'DELETE FROM account_domains WHERE domain = ? AND account_id = ?',
        domain,
        accountId,
      )
      return result.meta.changes > 0
    },
    async listDomains(accountId) {
      const {results} = await db
        .prepare(
          'SELECT domain FROM account_domains WHERE account_id = ? ORDER BY domain',
        )
        .bind(accountId)
        .all<{domain: string}>()
      return results.map((r) => r.domain)
    },

    async accountForIssuer(issuer) {
      const row = await db
        .prepare('SELECT account_id FROM account_issuers WHERE issuer = ?')
        .bind(issuer)
        .first<{account_id: string}>()
      return row?.account_id
    },
    async addIssuer(issuer, accountId, at) {
      const result = await run(
        'INSERT INTO account_issuers (issuer, account_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
        issuer,
        accountId,
        at,
      )
      if (result.meta.changes === 0)
        throw new StorageConflictError(`Issuer ${issuer} exists`)
    },
    async removeIssuer(issuer, accountId) {
      const result = await run(
        'DELETE FROM account_issuers WHERE issuer = ? AND account_id = ?',
        issuer,
        accountId,
      )
      return result.meta.changes > 0
    },
    async listIssuers(accountId) {
      const {results} = await db
        .prepare(
          'SELECT issuer FROM account_issuers WHERE account_id = ? ORDER BY issuer',
        )
        .bind(accountId)
        .all<{issuer: string}>()
      return results.map((r) => r.issuer)
    },
    async markAssertionUsed(id, expiresAt) {
      await sweep('used_assertions')
      const result = await run(
        'INSERT INTO used_assertions (id, expires_at) VALUES (?, ?) ON CONFLICT DO NOTHING',
        id,
        expiresAt,
      )
      return result.meta.changes === 1
    },

    async findPersonByEmail(email) {
      const row = await db
        .prepare(
          'SELECT * FROM people WHERE email = ? ORDER BY COALESCE(email_verified_at, created_at) DESC LIMIT 1',
        )
        .bind(email)
        .first<PersonRow>()
      return row ? person(row) : undefined
    },

    async findClaudeLinks(issuer, {subject, email, personId}) {
      const {results} = await db
        .prepare(
          'SELECT * FROM claude_links WHERE issuer = ? AND (subject = ? OR email = ? OR person_id = ?)',
        )
        .bind(issuer, subject, email, personId)
        .all<ClaudeLinkRow>()
      return results.map(claudeLink)
    },
    async saveClaudeLink(l) {
      const save = db
        .prepare(
          'INSERT INTO claude_links (issuer, subject, email, person_id, seen_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (issuer, subject) DO UPDATE SET email = excluded.email, person_id = excluded.person_id, seen_at = excluded.seen_at',
        )
        .bind(l.issuer, l.subject, l.email, l.personId ?? null, l.seenAt)
      if (l.personId === undefined) {
        await save.run()
        return
      }
      await db.batch([
        db
          .prepare(
            'UPDATE claude_links SET person_id = NULL, seen_at = ? WHERE issuer = ? AND person_id = ? AND subject <> ?',
          )
          .bind(new Date().toISOString(), l.issuer, l.personId, l.subject),
        save,
      ])
    },
    async resetClaudeLinks(accountId, email, at) {
      const member = await db
        .prepare(
          'SELECT 1 AS x FROM people p JOIN memberships m ON m.person_id = p.id WHERE p.email = ? AND m.account_id = ?',
        )
        .bind(email, accountId)
        .first()
      if (!member) return false
      await db.batch([
        db
          .prepare('UPDATE people SET email_verified_at = ? WHERE email = ?')
          .bind(new Date(0).toISOString(), email),
        db
          .prepare(
            'UPDATE claude_links SET person_id = NULL, seen_at = ? WHERE email = ?',
          )
          .bind(at, email),
      ])
      return true
    },

    async addMembership(m, at) {
      await run(
        'INSERT INTO memberships (account_id, person_id, role, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING',
        m.accountId,
        m.personId,
        m.role,
        at,
      )
    },
    async listMemberships(personId) {
      const {results} = await db
        .prepare(
          'SELECT account_id, person_id, role FROM memberships WHERE person_id = ? ORDER BY account_id',
        )
        .bind(personId)
        .all<{account_id: string; person_id: string; role: string}>()
      return results.map(
        (r): MembershipRecord => ({
          accountId: r.account_id,
          personId: r.person_id,
          role: r.role,
        }),
      )
    },
    async isMember(accountId, personId) {
      const row = await db
        .prepare(
          'SELECT 1 AS x FROM memberships WHERE account_id = ? AND person_id = ?',
        )
        .bind(accountId, personId)
        .first()
      return !!row
    },

    async listMembers(accountId) {
      const {results} = await db
        .prepare(
          'SELECT p.*, m.role AS m_role, m.created_at AS m_created FROM memberships m JOIN people p ON p.id = m.person_id WHERE m.account_id = ? ORDER BY p.email, p.id',
        )
        .bind(accountId)
        .all<PersonRow & {m_role: string; m_created: string}>()
      return results.map(
        (r): AccountMember => ({
          person: person(r),
          role: r.m_role,
          joinedAt: r.m_created,
        }),
      )
    },
    async removeMembership(accountId, personId, at) {
      if (!(await this.isMember(accountId, personId))) return undefined
      const live = await db
        .prepare(
          'SELECT id FROM studio_sessions WHERE person_id = ? AND revoked_at IS NULL AND site_id IN (SELECT id FROM sites WHERE account_id = ?)',
        )
        .bind(personId, accountId)
        .all<{id: string}>()
      // One batch, so there's no moment with the membership gone and its
      // sessions alive, which signing in again would bring back to life.
      await db.batch([
        db
          .prepare(
            'UPDATE studio_sessions SET revoked_at = ? WHERE person_id = ? AND revoked_at IS NULL AND site_id IN (SELECT id FROM sites WHERE account_id = ?)',
          )
          .bind(at, personId, accountId),
        db
          .prepare(
            'DELETE FROM memberships WHERE account_id = ? AND person_id = ?',
          )
          .bind(accountId, personId),
      ])
      return {revokedSessionIds: live.results.map((r) => r.id)}
    },

    async createAttempt(a: SignInAttemptRecord) {
      await sweep('sign_in_attempts')
      await run(
        'INSERT INTO sign_in_attempts (id, cookie_hash, site_id, origin, state, code_challenge, google_verifier, nonce, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        a.id,
        a.cookieHash,
        a.siteId,
        a.origin,
        a.state,
        a.codeChallenge,
        a.googleVerifier,
        a.nonce,
        a.expiresAt,
      )
    },
    async consumeAttempt(id, now) {
      const row = await db
        .prepare(
          'SELECT * FROM sign_in_attempts WHERE id = ? AND used_at IS NULL AND expires_at >= ?',
        )
        .bind(id, now)
        .first<{
          id: string
          cookie_hash: string
          site_id: string
          origin: string
          state: string
          code_challenge: string
          google_verifier: string
          nonce: string
          expires_at: string
        }>()
      if (!row) return undefined
      // Only one caller gets to flip `used_at`.
      const claimed = await run(
        'UPDATE sign_in_attempts SET used_at = ? WHERE id = ? AND used_at IS NULL',
        now,
        id,
      )
      if (claimed.meta.changes !== 1) return undefined
      return {
        id: row.id,
        cookieHash: row.cookie_hash,
        siteId: row.site_id,
        origin: row.origin,
        state: row.state,
        codeChallenge: row.code_challenge,
        googleVerifier: row.google_verifier,
        nonce: row.nonce,
        expiresAt: row.expires_at,
      }
    },
    async createCode(c: SignInCodeRecord) {
      await sweep('sign_in_codes')
      await run(
        'INSERT INTO sign_in_codes (hash, person_id, site_id, origin, code_challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        c.hash,
        c.personId,
        c.siteId,
        c.origin,
        c.codeChallenge,
        c.expiresAt,
      )
    },
    async consumeCode(hash, now) {
      const row = await db
        .prepare(
          'SELECT * FROM sign_in_codes WHERE hash = ? AND used_at IS NULL AND expires_at >= ?',
        )
        .bind(hash, now)
        .first<{
          hash: string
          person_id: string
          site_id: string
          origin: string
          code_challenge: string
          expires_at: string
        }>()
      if (!row) return undefined
      const claimed = await run(
        'UPDATE sign_in_codes SET used_at = ? WHERE hash = ? AND used_at IS NULL',
        now,
        hash,
      )
      if (claimed.meta.changes !== 1) return undefined
      return {
        hash: row.hash,
        personId: row.person_id,
        siteId: row.site_id,
        origin: row.origin,
        codeChallenge: row.code_challenge,
        expiresAt: row.expires_at,
      }
    },

    async createSession(s) {
      await run(
        'INSERT INTO studio_sessions (id, secret_hash, person_id, site_id, origin, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        s.id,
        s.secretHash,
        s.personId,
        s.siteId,
        s.origin,
        s.createdAt,
        s.expiresAt,
      )
    },
    async getSession(id) {
      const row = await db
        .prepare('SELECT * FROM studio_sessions WHERE id = ?')
        .bind(id)
        .first<SessionRow>()
      return row ? session(row) : undefined
    },
    async listSessions(siteId, now) {
      const {results} = await db
        .prepare(
          'SELECT s.*, p.name AS p_name, p.email AS p_email, p.created_at AS p_created, p.email_verified_at AS p_verified FROM studio_sessions s JOIN people p ON p.id = s.person_id WHERE s.site_id = ? AND s.revoked_at IS NULL AND s.expires_at >= ? ORDER BY s.created_at DESC, s.id',
        )
        .bind(siteId, now)
        .all<
          SessionRow & {
            p_name: string
            p_email: string
            p_created: string
            p_verified: string | null
          }
        >()
      return results.map((r) => ({
        ...session(r),
        person: person({
          id: r.person_id,
          name: r.p_name,
          email: r.p_email,
          created_at: r.p_created,
          email_verified_at: r.p_verified,
        }),
      }))
    },
    async revokeSession(id, at) {
      const result = await run(
        'UPDATE studio_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL',
        at,
        id,
      )
      return result.meta.changes > 0
    },

    async addAudit(a: AuditRecord) {
      await run(
        'INSERT INTO audit_log (at, person_id, site_id, tool, outcome) VALUES (?, ?, ?, ?, ?)',
        a.at,
        a.personId,
        a.siteId ?? null,
        a.tool,
        a.outcome,
      )
    },
    async listAudit({siteId, limit}) {
      const {results} = await (siteId === undefined
        ? db
            .prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?')
            .bind(limit)
        : db
            .prepare(
              'SELECT * FROM audit_log WHERE site_id = ? ORDER BY id DESC LIMIT ?',
            )
            .bind(siteId, limit)
      ).all<{
        at: string
        person_id: string
        site_id: string | null
        tool: string
        outcome: string
      }>()
      return results.map(
        (r): AuditRecord => ({
          at: r.at,
          personId: r.person_id,
          ...(r.site_id === null ? {} : {siteId: r.site_id}),
          tool: r.tool,
          outcome: r.outcome,
        }),
      )
    },
  }
}
