-- Each site gets a default key the admin page can show again: kept encrypted
-- with the server's key secret (BACKSTAGE_VERSIONS_KEY_SECRET).
ALTER TABLE keys ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0;
ALTER TABLE keys ADD COLUMN encrypted_key TEXT;
