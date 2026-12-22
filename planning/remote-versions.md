# Remote versions

Status: all nine slices are built (1 to 6 on branch
`worktree-remote-versions-f0b5f8`, 7 to 9 on `worktree-remote-versions-2-85812e`
on top of it; not merged or pushed). The hosted Worker is deployed (see
"Deployment"); slice 9 (admin page, default keys) went live on 2026-12-19 with
the `0002` migration and the key secret. Still open: the Free/Paid check under
"Open questions". Also left: publishing the versions server (see "Later") and
the follow-ups in the handoff notes. Design sketch: the "Backstage remote
versions & merge UI" canvas (claude.ai artifact `Sou6ka9jFcy94J4kkGSnZB`); its
boards are Main (spec), StagingVersions (remote panel and preview), Merge,
VersionsPanel (dev table), SaveVersion, AccessKey and DevPublish.

A remote site (a deployed build with Studio loaded, for example a review site)
saves named **versions** of a project's state to a **versions server**. Local
dev lists, previews and three-way merges those versions into the local state,
then applies the result and saves it into the project through the dev server
(`planning/dev-server.md`). After review the developer commits and deploys, and
the version is marked merged.

## Decisions

- Versions server: AGPL-3.0, like Studio. Lives in this repo as
  `packages/server`.
- No per-user sign-in. Anyone with a site's access key may list, read, save,
  rename, delete and mark merged that site's versions. Author is self-declared
  (name remembered in the browser), stored as `{name, id?}` so real ids can come
  later.
- Since 2026-12-22, with Google sign-in on the hosted server: a signed-in person
  may rename, edit the note of, delete and restore only versions they saved
  while signed in (`author.id` is their person id, set by the server). Any site
  access key or the admin key ("the main key" in the ticket) may do so for every
  version, including those with no signed-in author. Status changes (merge,
  dismiss) stay open to everyone. Studio falls back to a key it also holds when
  the session is refused.
- Access keys (`bs_site_…`) never ship in builds. They come from
  `?gui=bs_site_…` or `#gui=bs_site_…` (hash form never reaches server logs),
  from the Enter access key dialog, or in dev from a git-ignored `.env.local`
  (`VITE_BACKSTAGE_KEY`, passed as `devKey`). Studio stores the key in
  localStorage and strips it from the URL with `history.replaceState`. Several
  named keys per site, each revocable. Allowed origins per site are optional.
  Remote sites should send `Referrer-Policy: no-referrer`.
- An admin key (`bs_admin_…`, one or more per account, never in builds) creates
  sites and issues, names and revokes access keys. Site keys can restore a
  deleted version within 30 days (they could delete it, so undo adds no power).
- Multi-tenant from day one: account → site → project (the `projectId` from
  `getProject(id)`, unique within the site) → version. No project picker
  anywhere. Account and site are part of every storage key and query; the key
  decides which site a request can reach.
- Say "remote", never "staging", in UI and API names.
- UI uses existing `--studio-*` tokens. New tokens only where nothing fits; the
  design lists them (merge sides, conflict, danger, success, input bg, overlay,
  dialog shadow).
- Writing into the repo is the dev server's job, never the versions server's.
  "Apply & save to project" reuses `publishToProject()`.
- Versioned API (`/v1`) with a provider conformance test suite that any backend
  must pass.

## Architecture

```
remote site: Studio (mode 'remote')                versions server (AGPL)                storage
  Save version   ── POST {state, baseState} ───▶   handler(Request) → Response   ──▶   Directory   (accounts, sites, keys)
  Versions panel ── GET list / version ────────▶   bearer key → account + site   ──▶   VersionStore (meta rows + {state, baseState} blobs)

local dev: Studio (mode 'dev')
  Versions panel + Merge… + JSON  ── same API, key from .env.local / localStorage
  Merge dialog: diff3(base = baseState, theirs = version.state, mine = local) → picks → applyMerge
  Apply & save to project ── publishToProject([projectId]) ──▶ dev server ──▶ state JSON in the repo
                          ── PATCH {status: 'merged'} ───────▶ versions server
```

Two seams for other backends:

1. **Server side**: `Directory` + `VersionStore` interfaces inside the versions
   server (D1/R2, SQLite, git, …).
2. **Studio side**: `RemoteVersionsProvider`, which Studio talks to.
   `httpVersionsProvider()` speaks the HTTP protocol below; someone can
   implement the provider directly on Supabase, Firebase or a CMS and skip our
   server.

### Package: `packages/server`

- Workspace name `@unseenco/backstage-server`, `private: true` until
  going public, AGPL-3.0.
- Same shape as `packages/dev-server`: a web-standard handler,
  `createVersionsHandler(options)`, `(request: Request) => Promise<Response>`,
  so one implementation runs on Node 18+, Cloudflare Workers, Deno or any
  platform with `Request`/`Response`.
- `src/protocol.ts`: wire types and constants. Studio keeps a copy in
  `backstage/shared/src/versionsProtocol.ts`; a test keeps them equal (same
  pattern as the dev server).
- `src/handler.ts`: routing, auth, CORS, validation, size limits, error shape.
  Storage only through the interfaces.
- `src/keys.ts`: key generation (`bs_site_<keyId>_<secret>`,
  `bs_admin_<keyId>_<secret>`) and SHA-256 hashing (Web Crypto, so it runs on
  Workers). Only hashes are stored; the `keyId` lets admins name and revoke a
  key without its secret.
- `src/storage/types.ts`: the interfaces. `src/storage/memory.ts` (tests,
  demos), `src/storage/fs.ts` (JSON files on disk: local testing and
  single-process Node hosting). The production backend comes later (slice 7).
- `src/storage/conformance.ts`: `describeVersionsStorage(name, makeStorage)`, a
  Jest suite every backend runs.
- `src/node.ts` + `src/cli.ts`:
  `backstage-versions serve --data <dir> --port <n>`;
  `backstage-versions account create <id>` (prints the first admin key) works
  directly on a filesystem store for bootstrap. Site and key admin go through
  the HTTP admin API so they work against any deployment: `--server <url>/v1`
  (or `BACKSTAGE_VERSIONS_SERVER`) with `account create` (root key in
  `BACKSTAGE_VERSIONS_ROOT_KEY`), `site list|create|update` and
  `key list|create|revoke` (admin key in `BACKSTAGE_VERSIONS_ADMIN_KEY`). Keys
  come from env vars, never flags, so they stay out of shell history.
  `src/adminClient.ts` is the client behind them.
- Cloudflare (slice 7): `src/storage/cloudflare.ts`
  (`cloudflareStorage({db, bucket})`: D1 holds accounts, sites, keys and the
  version index, R2 holds `{state, baseState}` at the blob layout below),
  `src/worker.ts` (the Worker entry; bindings `DB`, `VERSIONS_BUCKET`, secret
  `BACKSTAGE_VERSIONS_ROOT_KEY`, var `BACKSTAGE_VERSIONS_BASE_PATH`; also built
  to `dist/worker.mjs`, export `./worker`), `migrations/0001_init.sql`,
  `wrangler.toml` (placeholders marked `PLACEHOLDER`), `.dev.vars.example`.
  Typed against the few D1/R2 methods it uses, so no `@cloudflare/workers-types`
  (its `.ts` sources don't compile with this repo's TypeScript and DOM lib; the
  tests `require('miniflare')` untyped for the same reason). Inserts use
  `ON CONFLICT DO NOTHING` and check `changes` for conflicts; a version's row is
  written before its blob so a duplicate id never overwrites a body, and the row
  is removed again if the blob write fails. It implements the optional
  `VersionStore.getBodyText`, so `GET …/versions/:id` splices the stored text
  into the response instead of parsing and re-serializing the state. The Worker
  var `BACKSTAGE_VERSIONS_MAX_BODY_BYTES` caps request size (see "Open
  questions").

### Storage interfaces

```ts
interface Directory {
  createAccount(a: AccountRecord): Promise<void>
  getAccount(id): Promise<AccountRecord | undefined>
  createSite(s: SiteRecord): Promise<void> // fails if the id exists
  getSite(id): Promise<SiteRecord | undefined>
  listSites(accountId): Promise<SiteRecord[]>
  updateSite(
    id,
    patch: {name?; allowedOrigins?},
  ): Promise<SiteRecord | undefined>
  createKey(k: KeyRecord): Promise<void> // site and admin keys; hash only
  findKeyByHash(hash): Promise<KeyRecord | undefined>
  listKeys(scope: {accountId} | {siteId}): Promise<KeyRecord[]>
  revokeKey(keyId, at): Promise<KeyRecord | undefined>
}

interface VersionStore {
  list(
    scope: VersionScope,
    q: {status?; includeDeleted?; limit; cursor?},
  ): Promise<{items: VersionMeta[]; cursor?}>
  get(scope, id, opts?: {includeDeleted?}): Promise<StoredVersion | undefined> // meta + {state, baseState}
  create(scope, meta: VersionMeta, body: {state; baseState}): Promise<void>
  update(
    scope,
    id,
    patch: {label?; note?; status?; deletedAt?: string | null; updatedAt},
  ): Promise<VersionMeta | undefined>
  purge(scope, id): Promise<boolean> // hard delete, for retention jobs
}

type VersionScope = {accountId: string; siteId: string; projectId: string}
```

- Version ids are ULIDs (time-sortable), so newest-first is a reverse scan on
  any backend; cursors are opaque.
- Blob layout for object stores:
  `accounts/:account/sites/:site/projects/:project/versions/:id.json` holding
  `{state, baseState}`; index row per version
  (`id, account_id, site_id, project_id, label, note, author_name, author_id, created_at, updated_at, deleted_at, status, revision, base_revision, definition_version, changed, sheets`).
- Delete is soft (`deletedAt`); deleted versions are hidden from lists and kept
  30 days; admins can restore. Purging after 30 days is a later job.

### Wire protocol (v1)

Base `…/v1`. Every request except a CORS preflight and `GET /v1/health` sends
`authorization: Bearer <key>`. JSON in and out. Errors:
`{ok: false, error, message}` with `error` one of
`bad-request | unauthorized | forbidden | not-found | too-large | conflict | server`
and the matching status.

`P = /v1/sites/:siteId/projects/:projectId`. A site key only reaches its own
`:siteId` (403 otherwise). A project appears on its first save.

| Route                                | Does                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| `GET /v1/health`                     | `{ok, name: 'backstage-versions-server', apiVersion}`                                |
| `GET /v1/sites/:siteId`              | `{ok, site: {id, name}, key: {id, name}}`; the access key dialog checks keys with it |
| `GET P/versions?status&cursor&limit` | newest first: `{ok, items: RemoteVersionMeta[], cursor?}`                            |
| `POST P/versions`                    | `SaveVersionInput` → `{ok, version: RemoteVersionMeta}`                              |
| `GET P/versions/:id`                 | `{ok, version: RemoteVersion}` (meta + `state` + `baseState`)                        |
| `PATCH P/versions/:id`               | `{label?, note?, status?}` → `{ok, version}` (bumps `updatedAt`; last write wins)    |
| `DELETE P/versions/:id`              | soft delete → `{ok}`                                                                 |
| `POST P/versions/:id/restore`        | undo a soft delete within 30 days → `{ok, version}`                                  |

Admin (account admin key; only its own account):

| Route                                                                        | Does                                                        |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `GET /v1/admin/sites` · `POST /v1/admin/sites` `{id, name, allowedOrigins?}` | list / create sites                                         |
| `PATCH /v1/admin/sites/:siteId`                                              | rename, set allowed origins                                 |
| `GET /v1/admin/sites/:siteId/keys` · `POST …/keys` `{name}`                  | list keys (no secrets) / issue a key (secret returned once) |
| `DELETE /v1/admin/sites/:siteId/keys/:keyId`                                 | revoke                                                      |

Types (shared with Studio):

```ts
type VersionStatus = 'open' | 'merged' | 'dismissed'
type RemoteVersionMeta = {
  id: string
  site: string
  projectId: string
  label: string
  note?: string
  author: {name: string; id?: string}
  createdAt: string
  updatedAt: string
  source: {env: 'remote' | 'dev'; url?: string; buildId?: string}
  revision: string // state.revisionHistory[0]
  baseRevision?: string // baseState.revisionHistory[0]
  definitionVersion: string
  summary: {changed: number; sheets: string[]}
  status: VersionStatus
}
type RemoteVersion = RemoteVersionMeta & {
  state: OnDiskState
  baseState: OnDiskState
}
type SaveVersionInput = {
  state
  baseState
  label
  note?
  author: {name}
  source?
  summary?
}
```

- `state` is what the editor saved (`createContentOfSaveFile()`); `baseState` is
  what that remote build shipped (the `state` passed to `getProject`).
  `baseState` is the merge base.
- The server checks both are `OnDiskState`-shaped, fills `revision`,
  `baseRevision`, `definitionVersion`, ids and times. `summary` is computed by
  Studio (it already has the diff) and only sanity-checked.
- CORS: preflights answered for any origin (bearer keys, no cookies). If the
  site has `allowedOrigins`, other origins get 403.
- Limits: body 32 MiB (like the dev server), label ≤ 120 chars, note ≤ 2000,
  author name ≤ 80, projectId ≤ 200 chars. Per-key rate limiting belongs to the
  deployment (Cloudflare rules) for now.
- `dismissed`: the dev-mode table has an Open / Merged / Dismissed filter;
  dismissing is a `PATCH {status: 'dismissed'}`.

### Studio client: `backstage/studio/src/remoteVersions/`

- `types.ts`: `RemoteVersionsProvider` (`list`, `get`, `save`, `update`,
  `remove`, `checkAccess`) and the shared types.
- `httpVersionsProvider.ts`: `httpVersionsProvider({endpoint, site, devKey?})`,
  exported from `@unseenco/backstage/studio`.
- `accessKey.ts`: reads `gui` from the query or hash at init (only values
  starting `bs_site_`; `?gui` / `?gui=1` keep today's meaning), stores it in
  localStorage scoped by endpoint + site, strips it from the URL. `devKey` wins
  in dev. A 401 clears the stored key and reopens the dialog. "Forget key" in
  the panel footer clears it.
- `remoteVersions.ts`: config and access atoms, the access key dialog flow
  (`withAccess` re-asks once on 401), panel open state, row actions (rename,
  status, delete, restore, JSON), Save version, `currentProjectState()`
  (read-only) and `pendingProjectChanges()`.
- `preview.ts`: preview state and the temporary-transaction overlay.
- `mergeSession.ts`: the merge dialog's state and actions, and the dev rows'
  Changes summary (debounced in the panel, versions fetched once).
- `merge/diff3.ts` (engine), `merge/describe.ts` (summaries, field and keyframe
  comparisons for the dialog), `basedOn.ts`, `summarizeChanges.ts`,
  `relativeTime.ts`.
- Wiring:

  ```ts
  studio.initialize({
    remoteVersions: {
      mode: import.meta.env.DEV ? 'dev' : 'remote',
      provider: httpVersionsProvider({
        // endpoint: defaults to Unseen's hosted Worker
        site: 'acme-website',
        devKey: import.meta.env.VITE_BACKSTAGE_KEY,
      }),
    },
  })
  ```

  Without `remoteVersions` the UI stays hidden. The mode only decides which UI
  shows (dev adds Merge…, JSON and the dev filters). The app decides whether
  Studio loads on the remote site at all (for example only when `gui` is in the
  URL); Studio opens without a key and only asks for one when Save version or
  Versions needs it.

## Studio UI

From the design; exact copy lives on the canvas.

- **Toolbar** (right group, as built):
  `Publish, Save version, Versions, Details, Notifications, »`. Versions and
  Details pick which pane the right area shows (clicking the one showing hides
  the area). The chevron button hides and shows whichever pane is selected;
  while hidden, the right-edge hotspot shows it while hovered (floating layout),
  for versions as for details. Save version opens a popover. The "unseen
  versions" dot isn't built.
- **Save version popover** (320px, under the button): Your name (asked once,
  remembered in this browser), Version name, Note (optional), a summary ("9
  changed props across 4 objects, compared with this build." + "Everyone on this
  site will see it. The live site doesn't change until a developer merges it."),
  Cancel / **Save version** (primary). No key → access key dialog first. Saves
  one version per project that changed against its base; with one project, just
  that one.
- **Enter access key dialog** (380px): reason line ("Saving a version needs…" /
  "Seeing versions needs…"), mono input with `bs_site_…` placeholder, "Key not
  recognised for this site." error with `--studio-conflict`, Cancel / Continue,
  tip about `?gui=bs_site_…`. Validates with `GET /v1/sites/:siteId` before
  storing.
- **Versions panel**: takes the details pane's slot (floating: right 12px,
  320px; docked: the 350px right column), so the page never resizes; a details
  icon button in its header switches back to details. Intro line, rows with
  label, "Merged" badge, `{author} · {when} · {N} changes`, icon buttons Preview
  / Rename / Delete. Inline rename card, inline delete confirm with
  `--studio-danger`, then a "Deleted {label}" toast with Undo
  (`POST …/restore`). Footer: project (set in code), "refreshes while open",
  Forget key. Re-lists on open, on window focus and every 30s while open. Not
  designed yet: empty, error and loading states (follow existing Studio
  empty-state style).
- **Dev mode** adds to the same panel: Open / Merged / Dismissed filter, "Based
  on" (`r_…`, "3 revs behind local" / "older build"), Changes ("9 props · 3
  conflicts" / "merges cleanly", from running diff3 against local state), and
  per-row **JSON** download and **Merge…** (primary). The 880px table on the
  canvas is the docked/wide layout of the same component.
- **Preview**: loads the version's state into a read-only scratch copy; your own
  state and unsaved edits are untouched. A preview bar floats top centre:
  "Previewing **{label}** · {author} · {when} · read-only, your edits are kept"
  with **Edit from this version** and **Exit preview**. Edit from this version
  makes that state the working state (keeping the version's base), then a status
  bar says "Now editing from **{label}**. Save it as a new version when you're
  done." Clicking Preview again toggles it off. A version deleted by someone
  else stays previewable until you exit, with a notice. File:
  `studio/src/UIRoot/PreviewBar.tsx`.
- **Merge dialog** (dev mode, full screen, StateConflictDialog shell): header
  with version, author, source host, time, base revision and how far local is
  past it; legend Remote (theirs, `--studio-version-theirs`) / Local (mine,
  `--studio-version-mine`) / Published (the base: the state the remote build was
  deployed with; the UI never says "base"). Left: changed-objects tree (sheets →
  objects → props, counts, unresolved-conflict dots). Toolbar: All / Conflicts /
  Unresolved tabs, bulk Accept theirs / Accept mine / Restore auto-merge (each
  disabled while already in effect). Table: Change | Published | Remote | Local
  | Use, fixed column widths, one-line summaries (`describe.ts`). Non-conflicts
  auto-pick the changed side; conflicts start unresolved. Selected row detail:
  keyframe and track changes as per-side timeline lanes plus a time-aligned
  table (a keyframe change shows its whole track); other changes field by field.
  "Preview with this pick" isn't built (the dialog covers the page). Footer:
  counts; Cancel, Download merged JSON, **Apply to browser state** (Studio's
  state in this browser only), **Apply & save to project** (primary: apply,
  `publishToProject([projectId])`, then `PATCH {status: 'merged'}`). Both apply
  buttons stay disabled until nothing is unresolved.

## Merge engine

Pure functions in `studio/src/remoteVersions/merge/`, unit-tested on fixture
states:

```ts
diff3(base: OnDiskState, theirs: OnDiskState, mine: OnDiskState): MergePlan
type MergePlan = {changes: MergeChange[]; autoMerged: number; conflicts: number}
type MergeChange = {
  id: string
  path: {sheetId; variant?; objectKey?; prop?: string[]; keyframeId?; trackId?}
  kind: 'static' | 'keyframe' | 'track' | 'gsapClip' | 'sequenceLength' | 'object'
  op: 'add' | 'remove' | 'modify'
  base?: unknown; theirs?: unknown; mine?: unknown
  side: 'theirs' | 'mine' | 'same' | 'conflict'
  pick: 'theirs' | 'mine' | 'base' | null
}
applyMerge(plan, base, theirs, mine): OnDiskState
```

- Units: static overrides per leaf prop path per variant (compound props split
  into leaves, except `{r, g, b, a}` colours, which are one unit); keyframes
  matched by id (different keyframes of one track merge cleanly, the same id
  edited on both sides conflicts); a prop sequenced on both sides with different
  track ids, or made static on one side, is one whole-track conflict; GSAP clip
  start + duration is one unit; sequence length + `subUnitsPerUnit` is one unit;
  object added/removed.
- Before diffing, fold the deprecated `sequence` into `sequencesById.default`.
  Not done yet: migrating all three states to the current `definitionVersion`.
  Outline folders aren't merged.
- `applyMerge` sets
  `revisionHistory = [newId, mine[0], theirs[0], ...mine.slice(1)]` so the
  version counts as an ancestor and the existing `initialiseProjectState`
  conflict check stays quiet when the merged file ships.
- Apply writes the merged state with
  `drafts.historic.coreByProject[projectId] = merged` in one
  `getStudio().transaction` (one undo step), as `StateConflictDialog` does.

## Slices

Each lands on its own, with tests, typecheck and lint passing.

Commits (oldest first): plan `effa5181`; slice 1 `049379e1`; slice 2 `f1c0f0b9`,
`41d51a98`; slice 3 `9cfa168a`; slice 5 `ced8b4f4`; slice 4 `21833232`; slice 6
`0022fb3b`; review fixes from the user `f85b55fe`, `19cb68b7`, `f1fc5334`,
`cb795d12`; slice 7 `79b3f721`; slice 8 is the commit "docs: remote versions
manual page, changelog and compat coverage".

1. [x] **Versions server core**: `packages/server` with protocol (+
       shared copy and equality test), keys, handler (site + admin routes, auth,
       CORS, limits, soft delete), memory and filesystem storage, conformance
       suite, handler tests, Node adapter and `backstage-versions` CLI (`serve`,
       `account create`).
2. [x] **Studio client + toolbar**: `RemoteVersionsProvider`,
       `httpVersionsProvider`, `remoteVersions` initialize option, `gui` key
       handling, access key dialog, Save version button + popover, Versions
       button toggling the panel slot (list only), new tokens. Playground page
       `src/shared/remote-versions/` with the server mounted in the playground's
       Vite dev server (memory storage, a seeded site and key).
3. [x] **Versions panel**: rows, rename, delete + undo, refresh rules, Forget
       key, empty/error/loading states; dev-mode table columns and filters
       (changes column waits for slice 5).
4. [x] **Preview**: the version's state laid over the project with a temporary
       transaction (nothing persisted; Exit preview discards it), preview bar,
       Edit from this version as one undoable transaction.
5. [x] **Merge engine**: `diff3` + `applyMerge` with fixtures. The panel's
       Changes column is filled in slice 6.
6. [x] **Merge dialog**: tree, table, picks, detail, Download merged JSON, Apply
       only, **Apply & save to project** via `publishToProject()` + mark merged
       (only when every file was saved or downloaded); the dev panel's Changes
       line. Not built: "Preview with this pick" (the dialog covers the page).
7. [x] **Production backend**: Cloudflare Worker + D1 + R2 storage, Wrangler
       config with placeholders, D1 migrations, bootstrap through the root key
       secret, admin CLI over HTTP. Tested locally only: the conformance suite
       on D1 + R2 in Miniflare (`storage/cloudflare.test.ts`), the bundled
       Worker in Miniflare (`worker.test.ts`), and by hand under `wrangler dev`:
       CLI bootstrap (account, site, key), the playground's Studio saving a
       version (remote mode) and listing it with Merge… (dev mode), rename,
       status, delete, restore, 401 and CORS preflight with curl. Not deployed.
8. [x] **Docs + release**: `docs/guide/manual/remote-versions.md` (setup, access
       keys, reviewer and developer UI, running the server on Node and
       Cloudflare, custom providers; in the VitePress sidebar after Dev server),
       two CHANGELOG bullets under Unreleased, and the full-stack compat fixture
       now imports `httpVersionsProvider` and passes `remoteVersions` to
       `studio.initialize` (its production build fails if the export goes
       missing). The versions server isn't published, so it has no compat
       coverage; the docs say to run it from a checkout.
9. [x] **Admin page + default keys** (asked for 2026-12-19, so new internal
       projects don't need the CLI): each new site gets a default key named
       "Everyone", kept AES-GCM encrypted with the secret
       `BACKSTAGE_VERSIONS_KEY_SECRET` (key id as associated data) so it can be
       shown again; `GET|POST /v1/admin/sites/:id/default-key` (show / create or
       rotate). `GET /v1/admin/sites/:id/projects` (`VersionStore.listProjects`,
       in the conformance suite) and `?deleted=include` on version lists (items
       then carry `deletedAt`). The server hosts an admin page at its root
       (`src/adminUi/`: `assets.ts` serves `/`, `/admin.js`, `/admin.css` under
       a strict CSP; `client.ts` is bundled into `client.generated.ts` by
       `build:admin-ui`, and a test fails when that's stale): sign in with the
       admin key (kept for the tab only), create and rename sites, edit allowed
       origins, show / copy / rotate the default key, copy the Studio snippet,
       `.env.local` line and reviewer link, browse projects and versions (delete
       / restore), and named keys under "Other keys". D1 migration
       `0002_default_keys.sql`. CLI: `key default <site> [--rotate]`.

## Open questions

- **Workers Free or Paid**: Free unless state sizes say otherwise (the user
  would rather not pay). Measured on this machine (handler + Cloudflare code
  path, warm): a save costs about 6.5 ms of CPU per MB of request (2 MB: 13 ms;
  parse ~60%, re-serialize for R2 ~35%); fetching a version costs ~1 ms per MB
  since it now splices the stored R2 text into the response. The request holds
  both the edited state and the build's state, so Free's 10 ms covers saves up
  to about 1.5 MB, roughly 700 KB per state. `wrangler.toml` therefore sets
  `BACKSTAGE_VERSIONS_MAX_BODY_BYTES = "1500000"` so larger saves fail with a
  clear `too-large` error rather than Cloudflare's CPU-limit error. Check real
  project state file sizes; if any is near 700 KB, move to Paid ($5/month, 30 s
  CPU) and remove that var. Cloudflare's CPUs may be slower than this machine,
  so leave headroom.

## Deployment (Unseen's hosted server)

Since 2026-12-22 the default is the renamed Worker, `backstage-server` (same D1,
R2 and key secret; see `ai-support-side2-plan.md`). The rest of this section is
the original setup.

Agreed setup (2026-12-19). Studio's `httpVersionsProvider` defaults to the
Worker's URL (`DEFAULT_VERSIONS_ENDPOINT`); self-hosters pass `endpoint`.

Changed the same day: the Worker is served on its **workers.dev** URL, not
`backstage-versions.unseen.co`. A Workers custom domain needs the domain's DNS
zone in the same Cloudflare account, and `unseen.co`'s DNS is at GoDaddy
(`ns15`/`ns16.domaincontrol.com`); moving it would mean moving the whole
domain's DNS, so no. A separate domain registered in Cloudflare (~$10/year) is
the later option if the URL should be permanent; changing it then means changing
`DEFAULT_VERSIONS_ENDPOINT` in a release.

| Item               | Value                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Cloudflare account | developers@unseen.co's account (`c3610f8b…`)                                                                                         |
| Plan               | Free, with the 1.5 MB request cap (see "Open questions")                                                                             |
| Worker             | `backstage-versions` on `https://backstage-versions.unseen-studio.workers.dev` (deployed 2026-12-19), no base path, preview URLs off |
| D1                 | `backstage-versions`, location `weur`                                                                                                |
| R2                 | `backstage-versions`, location `weur`                                                                                                |
| Root key           | 32 random bytes in 1Password; Wrangler secret `BACKSTAGE_VERSIONS_ROOT_KEY` only while creating accounts, then deleted               |
| Account            | `unseen`                                                                                                                             |
| Sites              | One per internal project (e.g. `acme-website`), made on the admin page, with allowed origins set to its review domain                |
| Keys               | Each site's default key "Everyone", shown on the admin page (2026-12-19: everyone at Unseen shares it). Admin key in 1Password       |
| Key secret         | `BACKSTAGE_VERSIONS_KEY_SECRET`, 32 random bytes in 1Password, kept for good (changing it means rotating every site's default key)   |
| Rate limiting      | None yet: WAF rules need a zone, which workers.dev isn't. Follow-up: limit in the Worker (about 120 requests/min per IP)             |
| Backups            | D1 Time Travel (30 days) for the index; R2 bodies are write-once                                                                     |

`wrangler.toml` holds all of this, including the account and D1 ids (created
2026-12-19, as were the D1 database and R2 bucket). Runbook, from
`packages/server` (PowerShell):

1. `yarn wrangler login` with the Unseen account; `yarn wrangler whoami` gives
   the account id for `account_id`. (Wrangler now suggests Cloudflare's newer
   `cf` CLI; Wrangler still does all of this.)
2. `yarn wrangler d1 create backstage-versions --location weur` (paste the
   printed `database_id`), and
   `yarn wrangler r2 bucket create backstage-versions --location weur`.
3. `yarn wrangler d1 migrations apply DB --remote`.
4. Generate the root key
   (`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`),
   save it in 1Password, `yarn wrangler secret put BACKSTAGE_VERSIONS_ROOT_KEY`.
   Also the key secret, the same way, kept for good:
   `yarn wrangler secret put BACKSTAGE_VERSIONS_KEY_SECRET`.
5. `yarn wrangler deploy` (the first time it may ask to register the account's
   workers.dev subdomain); it prints the URL. Check
   `curl.exe https://backstage-versions.<subdomain>.workers.dev/v1/health`.
6. Create the account once with the CLI from source
   (`node -r esbuild-register src/cli.ts …`): set
   `$env:BACKSTAGE_VERSIONS_SERVER` to the URL above and
   `$env:BACKSTAGE_VERSIONS_ROOT_KEY`; `account create unseen --name "Unseen"`
   prints the admin key (1Password). From then on, sites and keys are made on
   the admin page at the Worker's root URL, signed in with that admin key.
7. `yarn wrangler secret delete BACKSTAGE_VERSIONS_ROOT_KEY` and
   `Remove-Item Env:BACKSTAGE_VERSIONS_ROOT_KEY`.

Per project:
`remoteVersions: {mode, provider: httpVersionsProvider({site, devKey: import.meta.env.VITE_BACKSTAGE_KEY})}`;
the review site sends `Referrer-Policy: no-referrer` and loads Studio only with
`gui` in the URL; share keys as `#gui=bs_site_…`; developers keep
`VITE_BACKSTAGE_KEY` in a git-ignored `.env.local`.

Answered:

- First production backend (2026-12-19): **one Cloudflare Worker + D1 (index,
  accounts, sites, keys) + R2 (`{state, baseState}` blobs)**, as the design
  assumed. Cloudflare Artifacts, a Git repo and Node + SQLite stay possible as
  later providers.
- Deployment values and the default endpoint (2026-12-19): as in "Deployment"
  above.
- Admin page and default keys (2026-12-19): one site per internal project stays;
  each site has a default key for everyone at Unseen, stored encrypted so it can
  be shown again (chosen over show-once); managed on a page hosted at the
  Worker's URL, signed in with the admin key. Cloudflare Access (Google sign-in
  for @unseen.co) in front of the page is a later option.
- Direction for the remaining follow-ups (2026-12-19), in rough order: a daily
  Cron Trigger on the Worker that purges versions deleted over 30 days ago; Save
  version exits a preview first; **Accept theirs** only applies to conflicts and
  remote-only changes (never reverts local-only ones); keep the versions server
  private until a project or two has used the hosted Worker, then publish it
  with `dist/worker.mjs` and the migrations; migrate `definitionVersion` before
  diffing when the state format next changes; the unseen-versions dot last.

## Handoff notes

Slices 1 to 8 are merged into `main`. Don't push without the user asking.

**Checks per slice:** `yarn typecheck`; `yarn test backstage/studio` and
`yarn test packages/server`; eslint on touched files only:
`yarn eslint --ext ts,tsx --rulesdir ./devEnv/eslint/rules --max-warnings 0 <files>`;
`yarn prettier --write <files>` (touched files only: prettier on whole folders
makes stat-only `M` noise under `core.autocrlf=true`; `git checkout -- .` clears
it when there's no content diff; don't use `git add --renormalize`). Markdown
uses `proseWrap: always`, except `planning/dev-server.md`, which is unwrapped:
don't run prettier on it.

**Playground:** `yarn workspace playground run serve --port 8082 --strictPort`
(background; stop it with `taskkill /PID <pid> /T /F` when done). Page:
`http://localhost:8082/shared/remote-versions/`; add `?mode=dev` for dev mode
and `?gui=bs_site_playground_demokeydemokeydemokeydemokey0000` to store the demo
key. The versions server is in memory
(`packages/playground/devEnv/versionsServerPlugin.ts`, mounted at
`/__versions/v1`, account `demo`, site `playground`), so versions vanish when
the server restarts. The demo loads `state.json`, and Apply & save to project
writes it through the dev server (`packages/playground/backstage.config.json`):
revert it with git after testing. `window.remoteVersionsDemo = {studio, headline}`
lets a script drive edits.

**Browser checks:** the veamos MCP was often unreachable ("Session not found"),
so checks ran as headless Playwright scripts
(`require('<repo>/node_modules/playwright')`) from the session's scratchpad.
Studio renders in a shadow root: `document.querySelector` won't find its
elements, Playwright locators and `locator.evaluate` do. A keyframe test setup
can be made by POSTing a version with crafted `state` / `baseState` to
`…/sites/playground/projects/Remote%20versions%20demo/versions`
(`Authorization: Bearer <site key>`) and writing the local side into
`state.json`.

**Quirks:**

- `createContentOfSaveFile()` adds a revision every call: never use it for
  display. `currentProjectState()` reads `atomP.historic` without side effects.
- `atomP.historic` includes temporary transactions, so during a preview it
  returns the previewed state. Merge exits the preview first; Save version
  during a preview saves what's shown (follow-up: exit preview first).
- Version ids are ULIDs; account and site ids match `^[a-z0-9][a-z0-9-]{0,62}$`;
  keys are `bs_site_…` / `bs_admin_…`, only their SHA-256 is stored.
- `publishToProject()` returns
  `'saved' | 'downloaded' | 'incomplete' | 'failed'`; a version is marked merged
  only on saved or downloaded.
- Compat tests need Node 22: prefix PATH with
  `/c/Users/Ash/AppData/Local/nvm/v22.18.0` for that command only.

**Cloudflare Worker locally** (from `packages/server`; needs Node ≥
22.19 for Wrangler/Miniflare, the machine default Node 26 works): copy
`.dev.vars.example` to `.dev.vars`, `yarn cf:migrate:local`, then `yarn cf:dev`
(port 8787, state in `.wrangler/`, both git-ignored). Bootstrap with
`node -r esbuild-register src/cli.ts account create demo --server http://127.0.0.1:8787/v1`
(root key from `.dev.vars` in `BACKSTAGE_VERSIONS_ROOT_KEY`), then
`site create playground` and `key create playground --name dev` with the admin
key. Point the playground at it with
`VITE_BACKSTAGE_VERSIONS_ENDPOINT=http://127.0.0.1:8787/v1 yarn workspace playground run serve --port 8082 --strictPort`
and open the page with `?gui=<the site key>`. For a site with another id (e.g.
on the deployed Worker), also set `VITE_BACKSTAGE_VERSIONS_SITE=<site id>`.
Playwright: the toolbar buttons are found by
`getByTestId('GlobalToolbar-SaveVersionButton')` /
`'GlobalToolbar-VersionsButton'` (not by `title`); wait for
`box.sheet.project.ready` before scripting edits.

**CHANGELOG.md** is unwrapped (one line per bullet): don't run prettier on it,
it rewraps the whole file. The compat install rewrites the fixtures'
`package.json` versions: `git checkout` them afterwards.

**Follow-ups noticed, not done:** Save version while previewing (above);
`definitionVersion` migration before diffing; "Preview with this pick"; the
Versions button's unseen-versions dot; "Accept theirs" sets theirs for
local-only changes too (reverting them), which may not be what people expect.

## Later

- Offline cache of fetched versions in the dev server
  (`planning/dev-server.md`).
- Purge job for soft-deleted versions after 30 days; per-site quotas.
- Public release: publish `@unseenco/backstage-server`, storage
  adapters (Cloudflare, Node + SQLite, S3 + Postgres), deploy button, Docker
  image; hosted mode with sign-up and dashboard.
- Per-person sign-in: editor tokens minted with the admin key, real author ids.
