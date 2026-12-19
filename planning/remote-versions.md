# Remote versions

Status: slices 1 to 6 (server core, Studio client and toolbar, panel actions,
preview, merge engine, merge dialog) built; next is slice 7 (Cloudflare
backend), which needs account and deploy details. Design sketch: the "Backstage
remote versions & merge UI" canvas (claude.ai artifact
`Sou6ka9jFcy94J4kkGSnZB`); its boards are Main (spec), StagingVersions (remote
panel and preview), Merge, VersionsPanel (dev table), SaveVersion, AccessKey and
DevPublish.

A remote site (a deployed build with Studio loaded, for example a review site)
saves named **versions** of a project's state to a **versions server**. Local
dev lists, previews and three-way merges those versions into the local state,
then applies the result and saves it into the project through the dev server
(`planning/dev-server.md`). After review the developer commits and deploys, and
the version is marked merged.

## Decisions

- Versions server: AGPL-3.0, like Studio. Lives in this repo as
  `packages/versions-server`.
- No per-user sign-in. Anyone with a site's access key may list, read, save,
  rename, delete and mark merged that site's versions. Author is self-declared
  (name remembered in the browser), stored as `{name, id?}` so real ids can come
  later.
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

### Package: `packages/versions-server`

- Workspace name `@unseenco/backstage-versions-server`, `private: true` until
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
  the HTTP admin API so they work against any deployment.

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
- `remoteVersionsState.ts`: dataverse atoms: access
  (`unknown | needs-key | ok`), access dialog request, panel open, per-project
  list cache, preview, merge session, author name.
- Wiring:

  ```ts
  studio.initialize({
    remoteVersions: {
      mode: import.meta.env.DEV ? 'dev' : 'remote',
      provider: httpVersionsProvider({
        endpoint: 'https://versions.example/v1',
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

- **Toolbar** (right group, 32×32 `ToolbarIconButton`s): remote mode
  `Save version, Versions, Notifications, Details`; dev mode puts Publish first.
  Save version: floppy icon, opens a popover (`aria-expanded`). Versions:
  history icon, toggles the versions panel; a dot when there are versions you
  haven't seen. Selected buttons use `--studio-accent`.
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
  320px; docked: the 350px right column), so the page never resizes; "Back to
  details" in the header. Intro line, rows with label, "Merged" badge,
  `{author} · {when} · {N} changes`, icon buttons Preview / Rename / Delete.
  Inline rename card, inline delete confirm with `--studio-danger`, then a
  "Deleted {label}" toast with Undo (`POST …/restore`). Footer: project (set in
  code), "refreshes while open", Forget key. Re-lists on open, on window focus
  and every 30s while open. Not designed yet: empty, error and loading states
  (follow existing Studio empty-state style).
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
  `--studio-version-mine`) / Base. Left: changed-objects tree (sheets → objects
  → props, counts, unresolved-conflict dots). Toolbar: All / Conflicts /
  Unresolved tabs, bulk Accept theirs / Accept mine / Restore auto-merge. Table:
  Change | Base | Remote | Local | Use (Remote / Local / Base segmented
  control). Non-conflicts auto-pick the changed side; conflicts start
  unresolved. Selected row detail: value cards, colour swatches, keyframe lanes,
  "Preview with this pick" (scratch copy, scrubs the sequence). Footer: counts;
  Cancel, Download merged JSON, **Apply to browser state** (Studio's state
  in this browser only), **Apply & save to project** (primary: apply,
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
  into leaves); keyframes matched by id (different keyframes of one track merge
  cleanly, the same id edited on both sides conflicts); a prop sequenced on both
  sides with different track ids, or made static on one side, is one whole-track
  conflict; GSAP clip start + duration is one unit; sequence length +
  `subUnitsPerUnit` is one unit; object added/removed.
- Before diffing, migrate all three states to the current `definitionVersion`
  and fold the deprecated `sequence` into `sequencesById.default`. Outline
  folders aren't merged.
- `applyMerge` sets
  `revisionHistory = [newId, mine[0], theirs[0], ...mine.slice(1)]` so the
  version counts as an ancestor and the existing `initialiseProjectState`
  conflict check stays quiet when the merged file ships.
- Apply writes the merged state with
  `drafts.historic.coreByProject[projectId] = merged` in one
  `getStudio().transaction` (one undo step), as `StateConflictDialog` does.

## Slices

Each lands on its own, with tests, typecheck and lint passing.

1. [x] **Versions server core**: `packages/versions-server` with protocol (+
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
7. **Production backend**: Cloudflare Worker + D1 + R2 storage
   (`src/storage/cloudflare.ts`, Wrangler config, D1 migrations), deployment
   config, admin bootstrap; passes the conformance suite. Admin CLI commands for
   sites and keys against a deployed server.
8. **Docs + release**: `docs/guide/manual/remote-versions.md`, CHANGELOG, export
   `httpVersionsProvider` docs, compat coverage for whatever ships in the
   published package.

## Open questions

None right now.

Answered:

- First production backend (2026-12-19): **one Cloudflare Worker + D1 (index,
  accounts, sites, keys) + R2 (`{state, baseState}` blobs)**, as the design
  assumed. Cloudflare Artifacts, a Git repo and Node + SQLite stay possible as
  later providers.

## Later

- Offline cache of fetched versions in the dev server
  (`planning/dev-server.md`).
- Purge job for soft-deleted versions after 30 days; per-site quotas.
- Public release: publish `@unseenco/backstage-versions-server`, storage
  adapters (Cloudflare, Node + SQLite, S3 + Postgres), deploy button, Docker
  image; hosted mode with sign-up and dashboard.
- Per-person sign-in: editor tokens minted with the admin key, real author ids.
