# Publish requests

**Status:** steps 1 to 4 and the docs are built, 2026-12-28. Not deployed: the
hosted server still needs the migration and a deploy (step 5). Ticket: "Add
ability to request a version to be published from the remote/staging site. Devs
receive notification locally and is shared for the project so if one dev
publishes or dismisses it, it is recorded for other devs locally. Then also a
notification on remote for when a version has been published".

The ticket's screenshot is the Versions panel on a remote site, signed in: two
versions by different people, each with only a name, author, age and change
count. The request goes on those rows.

## What "publish" does today

- **Publish** in Studio writes the state file into the repo through the dev
  server. It exists only on a developer's machine.
- A remote version gets there by **Merge… → Apply & save to project**, which
  also marks it `merged`. Reviewers then see a **Merged** badge.
- The site itself changes only after someone commits and deploys.
- Nobody can publish from a remote site, and this plan keeps it so: the versions
  server never writes to the repo. A request asks a developer to do it.

So "published" has two moments: **merged into the project**, and **on this
site** after a deploy. The person who asked cares about the second.

## Recommendation

**A request is a few extra fields on the version, answered by the status
versions already have.** Merged means published, dismissed means dismissed. No
separate request object, so the two can't disagree.

```
              Request publish           Apply & save to project
open ───────────────────▶ requested ───────────────────────▶ merged ──deploy──▶ live
  ▲        Withdraw           │  ▲
  └───────────────────────────┤  │ Reopen, or ask again
                              ▼  │
                           dismissed
```

"Live" isn't stored. A merge puts the version's revision into the state file's
history, so a remote page can tell that its own build has it.

## How it behaves

### On the remote site

- Each open version gets **Request publish**, with an optional note. Anyone with
  access can ask, for any version: a client may pick a designer's.
- The row then shows **Requested**, by whom, and **Withdraw request**.
- The badge follows the outcome: **Merged** ("Waiting for a deploy"), then
  **Live**, or **Dismissed** with who.
- The person who asked and the version's author get one notification, when it is
  live. Merging and dismissing only change the badge (Ash, 2026-12-28).

### On a developer's machine

- A notification: "Charlie asks to publish “rave”", with the note, **Review**
  (opens the merge dialog) and **Dismiss request**. It shows as a toast once per
  browser. After a reload it waits quietly behind the bell until answered.
- Closing the notification hides it for you only. **Dismiss request** answers it
  for everyone. Reopen in the panel undoes that.
- In the panel, requested versions come first in Open, with the note.
- When another developer answers, the notification goes away and a quiet one
  says "Sam merged “rave”".
- **Publishing another way counts too.** After "Edit from this version" and
  Publish, the version stays open today. If a requested version's revision is in
  the file Studio just wrote, Studio marks it merged and says so, with Reopen.

## Where it is stored, and who sees it

In D1, on the version's row, so it is scoped to account, site and project like
everything else. Everyone with access to the site sees the request, the note and
who answered.

"Already shown" is kept per browser in `localStorage`. So is "I asked for this"
for people who use a key, since a key doesn't say who they are.

## How each side finds out: polling

**On load, then every 60 seconds while the tab is visible, plus on focus.** The
same for developers and remote pages (Ash, 2026-12-28). One new call,
`GET /v1/sites/:site/requests`, returns the requests waiting and those answered
in the last 30 days, for all the page's projects at once. At most 100, waiting
ones first.

Without a key or sign-in it doesn't poll, and it never opens the key dialog.

Cost, against Cloudflare's Free plan (checked 2026-12-28):

|                 | Worst case: 10 people, tab visible 8 hours   | Free, per day |
| --------------- | -------------------------------------------- | ------------- |
| Worker requests | 4,800, plus up to 480 CORS preflights        | 100,000       |
| D1 rows read    | under 300,000 (50 requests listed each time) | 5 million     |
| D1 rows written | a few per request made                       | 100,000       |

An open Versions panel already asks every 30 seconds per project, so this is
cheaper than what runs today. The calls carry no states, so the 10 ms CPU limit
isn't a concern.

**Push was considered.** The relay's WebSocket could carry it at almost no
running cost. But it accepts only signed-in people on sites with agents on,
refuses keys, and Studio never opens it in dev mode, where requests arrive.
Opening it up is much more work to save a minute's wait. Revisit if the wait
annoys.

## Server changes

**Migration** `0005_publish_requests.sql`, only additions, so the Worker can be
rolled back:

```sql
ALTER TABLE versions ADD COLUMN requested_at TEXT;
ALTER TABLE versions ADD COLUMN requested_by_name TEXT;
ALTER TABLE versions ADD COLUMN requested_by_id TEXT;
ALTER TABLE versions ADD COLUMN request_note TEXT;
ALTER TABLE versions ADD COLUMN resolved_at TEXT;
ALTER TABLE versions ADD COLUMN resolved_by_name TEXT;
ALTER TABLE versions ADD COLUMN resolved_by_id TEXT;
ALTER TABLE versions ADD COLUMN resolve_note TEXT;
CREATE INDEX versions_requested ON versions (account_id, site_id, requested_at)
  WHERE requested_at IS NOT NULL;
```

**Routes:** `GET /v1/sites/:site/requests`; `POST` and
`DELETE …/versions/:id/request`; and `PATCH …/versions/:id` with a status also
takes the name to record and the status it expects to replace (`fromStatus`).

**Two developers at once.** `update()` reads a version, then writes every field
back, so one change can silently undo another. It must write only the fields
that changed, and check the expected status in the same SQL statement:

- Dismissing works only on an open version. Otherwise it answers `409` and
  Studio says "Sam merged this 2 minutes ago".
- Merging also replaces `dismissed`, because the file has already been written.
- A second merge changes nothing: the first name and date stay.
- Of two people asking at once, the first request stays.

**Deploy**, each part with Ash's go-ahead: apply the migration, deploy the
Worker, then release Studio. In that order an older Studio keeps working. Steps
are in [ai-support.md](./ai-support.md) ("Hosted server").

## What it reuses

- `VersionStatus`, `setVersionStatus`, `openMerge` and the panel's rows.
- `notificationsStore`: action buttons, quiet notifications, the unread dot.
- `withAccess`, `hasAccessKey` and the provider interface. The new methods are
  optional, so a custom provider without them just has no request button. Local
  versions don't offer it either.
- `revisionHistory`, which `applyMerge` already fills with the version's head.
- The three storage backends and their conformance suite, and both copies of the
  protocol file.

## Permissions

| Action                 | Signed in         | Site key         |
| ---------------------- | ----------------- | ---------------- |
| Request publish        | Any version       | Any version      |
| Withdraw               | Your own requests | Any              |
| Merge, dismiss, reopen | Anyone, as today  | Anyone, as today |

- The server sets who asked and who answered from the sign-in. With a key it is
  the name typed in Studio, so it can be made up.
- The server can't tell a developer from a reviewer: "developer" only means
  Studio runs in dev mode. A reviewer calling the API directly could mark a
  version merged. That is true today and touches no code or site.
- **Escape names and notes.** A notification's message is Markdown put on the
  page as unsanitised HTML (`notify.tsx`). A note from a remote site would
  otherwise run script in a developer's Studio, which can write files.
  Notifications need a plain text message, and a test with HTML in a note, name
  and version name.

## When things go wrong

| Case                                       | What happens                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Offline, or the server is down             | Polling fails silently and retries. A click shows an error and changes nothing                   |
| No dev server                              | The notification still comes. Merging downloads the file and marks it merged, as today           |
| Signed out, or no key                      | No notifications. Opening Versions asks for access, as today                                     |
| The sign-in ended while the page is open   | Studio says so once, and goes on with the access key if it has one                               |
| File saved, but marking it merged fails    | The request stays. Studio checks its saved state again on the next poll and marks it then        |
| Merged but never committed                 | Everyone sees "waiting for a deploy". Reopen puts it back                                        |
| Version deleted while requested            | The request goes with it; restoring brings it back                                               |
| The merge skipped some changes             | Still "merged" and later "live": the badge means the version was taken, not that every value was |
| Over 50 revisions between merge and deploy | "Live" is missed; the badge stays on "waiting for a deploy"                                      |

**Limits:**

- Everyone finds out in Studio. A developer without Studio open doesn't hear of
  a request until they next open it (step 6).
- A developer hears only of requests for projects the open page has loaded.
- The live notification needs a visit within 30 days of the merge. With a key,
  it also needs the browser that asked or saved.
- Reopening a version and merging it again doesn't notify a second time.
- The panel's rows have no component tests; they were checked in a browser.

## Build steps

**Steps 1 to 4 cover the ticket.** Step 3 is the first point where it is useful:
requests arrive, answers are shared, and the badge shows the outcome.

| #   | Step                                                                                                      | Tests                                                                                                                          | Model                                     |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| 1   | Server: migration, storage, routes, expected status                                                       | Conformance on all three backends: two answers at once, withdraw, deleted, permissions; a rolled-back Worker on the new tables | Opus                                      |
| 2   | Plain-text notifications; provider methods; polling                                                       | HTML in every field; no key means no calls; hidden tab stops                                                                   | Sonnet                                    |
| 3   | Request, withdraw and badges in the panel; the developer's notification                                   | Two browsers on the playground, one in each mode                                                                               | Sonnet, design check on the current model |
| 4   | Outcome notifications on remote, "Live", marking merged after a plain Publish                             | Build with and without the revision; merge fails to record                                                                     | Opus                                      |
| 5   | Guide, changelog, local Worker run, then migrate, deploy and release (Ash's go-ahead)                     | A real request on the deployed demo                                                                                            | Sonnet                                    |
| 6   | Not built. Later: a Slack message per request; "Ask to publish" in Save version; a reason when dismissing |                                                                                                                                |                                           |

The migration already has the column for a dismissal reason (`resolve_note`,
unused so far), so step 6 needs no second one.

[Local versions](./local-versions.md) had to come first, since both change the
same Studio files. They are in main, so nothing blocks this now.

## Decisions

Built as recommended, except where Ash changed them.

1. **Reuse merged and dismissed as the answer to a request?** Recommended: yes.
   The catch: turning a request down also moves the version to Dismissed.
2. **When to tell the remote person: when merged, when it's on the site, or
   both?** Ash: only when it's live.
3. **Who gets told?** Recommended: whoever asked and the version's author. The
   alternative is everyone on the site.
4. **Can anyone request any version?** Recommended: yes, also with a key.
5. **Polling every minute rather than push?** Yes. Ash: also once on load.
6. **Is hearing about it only in Studio enough at first?** Recommended: yes,
   with Slack next if requests get missed.
