-- Backstage versions server on Cloudflare D1: accounts, sites, keys and the
-- version index. Version bodies ({state, baseState}) live in R2.

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE sites (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  name TEXT NOT NULL,
  -- JSON array of origins, or NULL when any origin may call.
  allowed_origins TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX sites_by_account ON sites (account_id, id);

CREATE TABLE keys (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('site', 'admin')),
  account_id TEXT NOT NULL,
  site_id TEXT,
  name TEXT NOT NULL,
  -- SHA-256 of the whole key, hex. The key itself is never stored.
  hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX keys_by_site ON keys (site_id, created_at);
CREATE INDEX keys_by_account ON keys (account_id, kind, created_at);

CREATE TABLE versions (
  account_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  -- ULID, so ORDER BY id DESC is newest first.
  id TEXT NOT NULL,
  label TEXT NOT NULL,
  note TEXT,
  author_name TEXT NOT NULL,
  author_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  status TEXT NOT NULL,
  -- JSON: {env, url?, buildId?}
  source TEXT NOT NULL,
  revision TEXT NOT NULL,
  base_revision TEXT,
  definition_version TEXT NOT NULL,
  changed INTEGER NOT NULL,
  -- JSON array of sheet ids.
  sheets TEXT NOT NULL,
  PRIMARY KEY (account_id, site_id, project_id, id)
);
