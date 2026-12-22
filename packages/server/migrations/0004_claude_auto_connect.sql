-- Claude's organisation auto-connect: Claude signs in the members of a Claude
-- organisation that an account trusts, without a consent screen. Only adds
-- tables and a nullable column, so the older Worker keeps working on the same
-- database.

-- A Claude organisation an account trusts, by its issuer URL. One account per
-- issuer: the issuer alone says which account an assertion is for.
CREATE TABLE account_issuers (
  issuer TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX account_issuers_by_account ON account_issuers (account_id);

-- Assertions already exchanged (a hash of the issuer and its `jti`), so each
-- works once. Rows go soon after the assertion expires.
CREATE TABLE used_assertions (
  id TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL
);

-- Claude's assertions name a person by email.
CREATE INDEX people_by_email ON people (email);

-- When Google last showed that this person holds their email (every sign-in).
-- An address can move to someone else, and the latest to prove it holds it.
-- NULL: not since the person was made.
ALTER TABLE people ADD COLUMN email_verified_at TEXT;

UPDATE people SET email_verified_at =
  (SELECT MAX(created_at) FROM studio_sessions WHERE person_id = people.id);

-- Which person a Claude account (the assertion's `iss` and `sub`) is, so an
-- address given to someone new doesn't bring its last holder's access along.
-- `person_id` is NULL until Google confirms who holds `email`, by a sign-in
-- after `seen_at`.
CREATE TABLE claude_links (
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  email TEXT NOT NULL,
  person_id TEXT,
  seen_at TEXT NOT NULL,
  PRIMARY KEY (issuer, subject)
);

CREATE INDEX claude_links_by_email ON claude_links (email);
