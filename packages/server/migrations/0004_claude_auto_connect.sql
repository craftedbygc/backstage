-- Claude's organisation auto-connect: Claude signs in the members of a Claude
-- organisation that an account trusts, without a consent screen. Only adds
-- tables, so the older Worker keeps working on the same database.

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
