-- People, how they sign in, which accounts they belong to, Studio sessions,
-- the audit log, and the switch that lets agents reach a site's Studio tabs.
-- Added for the Claude connector and Studio sign-in; the tables from 0001 and
-- 0002 are untouched, so the older Worker keeps working on the same database.

-- Agents may reach a site's open Studio tabs only when this is 1 (admin page).
ALTER TABLE sites ADD COLUMN mcp_enabled INTEGER NOT NULL DEFAULT 0;

-- A person, by Backstage's own id. The sign-in provider's id is never used
-- outside `identities`.
CREATE TABLE people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- How a person signs in: a provider (`google`) and its id for them.
CREATE TABLE identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  person_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (provider, subject)
);

CREATE INDEX identities_by_person ON identities (person_id);

-- Who belongs to an account. Every lookup of "what may this person reach"
-- starts here.
CREATE TABLE memberships (
  account_id TEXT NOT NULL,
  person_id TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_id, person_id)
);

CREATE INDEX memberships_by_person ON memberships (person_id);

-- A verified Google Workspace domain (the `hd` claim, lowercase) whose people
-- belong to an account. This table is the only place a company's domain is
-- named: the first row is added by the root key, see planning/.
CREATE TABLE account_domains (
  domain TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX account_domains_by_account ON account_domains (account_id);

-- A person's Studio sign-in for one site. Only a hash of the secret is stored.
CREATE TABLE studio_sessions (
  id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  person_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  -- The page origin it was made for; requests from another origin are refused.
  origin TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX studio_sessions_by_site ON studio_sessions (site_id, created_at);
CREATE INDEX studio_sessions_by_person ON studio_sessions (person_id);

-- A sign-in in progress: Studio's popup sent the person to Google. Used once.
CREATE TABLE sign_in_attempts (
  id TEXT PRIMARY KEY,
  -- SHA-256 of the secret in the popup's cookie.
  cookie_hash TEXT NOT NULL,
  site_id TEXT NOT NULL,
  origin TEXT NOT NULL,
  state TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  -- Backstage's own PKCE verifier and nonce for the Google round trip.
  google_verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

-- The one-time code the popup hands to Studio. Only its hash is stored.
CREATE TABLE sign_in_codes (
  hash TEXT PRIMARY KEY,
  person_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  origin TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

-- Every agent tool call: who, which site, which tool, when, and how it ended.
-- Never the arguments or results, which are project content.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  person_id TEXT NOT NULL,
  site_id TEXT,
  tool TEXT NOT NULL,
  -- `ok`, or the error code.
  outcome TEXT NOT NULL
);

CREATE INDEX audit_by_site ON audit_log (site_id, at);
CREATE INDEX audit_by_person ON audit_log (person_id, at);
