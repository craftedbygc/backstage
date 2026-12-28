-- Asking for a version to be published, and who answered: merged or dismissed
-- in `status`. Only adds columns, so the older Worker keeps working on the
-- same database.

ALTER TABLE versions ADD COLUMN requested_at TEXT;
ALTER TABLE versions ADD COLUMN requested_by_name TEXT;
ALTER TABLE versions ADD COLUMN requested_by_id TEXT;
ALTER TABLE versions ADD COLUMN request_note TEXT;

-- Who set `status` to merged or dismissed, and when. NULL while open.
ALTER TABLE versions ADD COLUMN resolved_at TEXT;
ALTER TABLE versions ADD COLUMN resolved_by_name TEXT;
ALTER TABLE versions ADD COLUMN resolved_by_id TEXT;
-- For a reason when dismissing. Nothing writes it yet.
ALTER TABLE versions ADD COLUMN resolve_note TEXT;

-- Every open Studio page lists a site's requests once a minute.
CREATE INDEX versions_requested ON versions (account_id, site_id, requested_at)
  WHERE requested_at IS NOT NULL;
