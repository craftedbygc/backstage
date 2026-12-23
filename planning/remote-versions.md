# Remote versions

Status (2026-12-23): built, merged and live on Unseen's hosted Worker. Open: the
Free/Paid check and the follow-ups below; publishing the versions server is
deferred.

How to use and self-host it:
[docs/guide/manual/remote-versions.md](../docs/guide/manual/remote-versions.md).
Server: `packages/server` (routes in `src/handler.ts`, types and limits in
`src/protocol.ts`). Studio: `backstage/studio/src/remoteVersions/`. Design: the
"Backstage remote versions & merge UI" canvas (claude.ai artifact
`Sou6ka9jFcy94J4kkGSnZB`).

A deployed build with Studio loaded saves named **versions** of a project's
state to a **versions server**. Local dev previews and three-way merges them,
then saves the result into the repo through the [dev server](./dev-server.md).

## Decisions and rules

- The versions server is AGPL-3.0, like Studio. It is a web-standard
  `(Request) => Promise<Response>` handler, so it runs on Node, Workers or Deno.
- Two seams for other backends: `Directory` + `VersionStore` in the server
  (`src/storage/`, every backend runs the `conformance.ts` suite), and
  `RemoteVersionsProvider` in Studio, so a backend can skip our server entirely.
- Multi-tenant: account → site → project → version. Account and site are part of
  every storage key and query; the credential decides which site a request
  reaches. No project picker.
- Say "remote", never "staging", in UI and API names.
- Writing into the repo is the dev server's job, never the versions server's.
- UI uses the `--studio-*` tokens. It never says "base": the merge base is
  "Published" (what the remote build shipped), theirs "Remote", mine "Local".

### Security

- Access keys (`bs_site_…`) and admin keys (`bs_admin_…`) never ship in builds.
  Only SHA-256 hashes are stored, except each site's default key, which is also
  kept AES-GCM encrypted with `BACKSTAGE_VERSIONS_KEY_SECRET` so the admin page
  can show it again (chosen over show-once).
- Studio takes a site key from any URL param or hash (`#backstage=bs_site_…`;
  the hash form never reaches server logs), from the dialog, or in dev from
  `VITE_BACKSTAGE_KEY` in a git-ignored `.env.local`. It stores it and strips it
  from the URL. Remote sites should send `Referrer-Policy: no-referrer`.
- CORS preflights pass for any origin (bearer tokens, no cookies); a site's
  `allowedOrigins` then refuse others with 403. Sign-in needs the origin listed.
- Signed-in people (Google, hosted server) may rename, edit the note of, delete
  and restore only versions they saved while signed in (`author.id` is set by
  the server). Any site key or the admin key may do so for every version. Merge
  and dismiss stay open to everyone. Studio falls back to a key it also holds
  when the session is refused.
- Without sign-in the author name is self-declared.
- Admin keys reach only their own account. The CLI takes keys from env vars,
  never flags, so they stay out of shell history.
- The admin page is served by the Worker under a strict CSP and keeps the admin
  key for the tab only.
- Delete is soft; deleted versions can be restored for 30 days.

### Merge engine (`remoteVersions/merge/diff3.ts`)

- Keyframes match by id, so different keyframes of one track merge and the same
  id edited on both sides conflicts. Don't drop ids from saved state.
- Non-conflicts pick the changed side; conflicts start unresolved and block both
  apply buttons.
- The merged `revisionHistory` includes the version's head, so core's conflict
  check stays quiet when the file ships.

## Gotchas

- `createContentOfSaveFile()` adds a revision on every call: never use it for
  display. `currentProjectState()` reads without side effects.
- `atomP.historic` includes temporary transactions (version previews and agent
  previews). Use `ownProjectState()` for anything written back.
- A version is marked merged only if `publishToProject()` returns `'saved'` or
  `'downloaded'`.
- `src/protocol.ts` is copied to `backstage/shared/src/versionsProtocol.ts`; a
  test keeps them equal.
- `src/adminUi/client.ts` is bundled into `client.generated.ts` by
  `build:admin-ui`; a test fails when it is stale.
- `storage/cloudflare.ts` types D1 and R2 by hand, and tests require `miniflare`
  untyped: the Cloudflare types don't compile with this repo's TypeScript.
- The versions server isn't published, so compat tests don't cover it (the
  full-stack fixture only covers `httpVersionsProvider`).

## Local testing

Playground: `yarn workspace playground run serve`, page
`/shared/remote-versions/` (`?mode=dev` for dev mode;
`?backstage=bs_site_playground_demokeydemokeydemokeydemokey0000` stores the demo
key). Its server is in memory (`playground/devEnv/versionsServerPlugin.ts`).
Apply & save to project writes the demo's `state.json`: revert it after testing.
`window.remoteVersionsDemo = {studio, headline}` lets a script drive edits.
Studio is in a shadow root; the toolbar buttons have the test ids
`GlobalToolbar-SaveVersionButton` and `GlobalToolbar-VersionsButton`. Wait for
`box.sheet.project.ready` before scripted edits.

Worker (from `packages/server`, Node ≥ 22.19): copy `.dev.vars.example` to
`.dev.vars`, `yarn cf:migrate:local`, `yarn cf:dev` (port 8787). Bootstrap with
`node -r esbuild-register src/cli.ts account create demo --server http://127.0.0.1:8787/v1`
(root key in `BACKSTAGE_VERSIONS_ROOT_KEY`), then `site create playground` and
`key create playground --name dev` with the admin key in
`BACKSTAGE_VERSIONS_ADMIN_KEY`. Point the playground at it with
`VITE_BACKSTAGE_VERSIONS_ENDPOINT=http://127.0.0.1:8787/v1` (and
`VITE_BACKSTAGE_VERSIONS_SITE=<id>` for another site).

## Loading Studio from the URL

`isStudioRequested()` from `@unseenco/backstage/studio-requested` (built
2026-12-23; use and host notes:
[docs/guide/manual/studio.md](../docs/guide/manual/studio.md)).

- A helper, and the host keeps the `import()` of Studio. A `studio.initialize()`
  option would run only after Studio is downloaded. Rejected: a loader in our
  package or injected by the Vite plugin (ships the AGPL Studio chunk in every
  build that imports it, or is Vite-only and can't take live options).
- The default param is `backstage`, not `gui` (Ash). It remembers a flag per tab
  in `sessionStorage`, never the value, which may be a key.
- Security: it is a visibility switch, not access control. Anyone can type it;
  versions still need a key or sign-in.
- The entry point imports neither core nor Studio; keep it that way.
- A Studio chunk the build emits is deployed, so distributed under the AGPL even
  if never fetched. A build flag in front of the check keeps it out.

## Deployment (Unseen's hosted server)

One Worker, `backstage-server`, serves versions, sign-in, the admin page and the
Claude connector. **Deploys, secrets and remote migrations need Ash's
go-ahead.** Routine deploy, the live version and rollback are in
[ai-support.md](./ai-support.md) ("Hosted server"); ids and settings are in
`packages/server/wrangler.toml`.

| Item      | Value                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------ |
| Account   | developers@unseen.co's Cloudflare account (`c3610f8b…`), Free plan                                     |
| Worker    | `https://backstage-server.unseen-studio.workers.dev`, preview URLs off                                 |
| D1 / R2   | both named `backstage-versions`, `weur` (kept through the Worker rename)                               |
| KV        | `backstage-server-oauth` (binding `OAUTH_KV`)                                                          |
| Public    | `https://backstage.unseen.co`: Netlify rewrites (`netlify.toml`) for `/v1`, `/oauth`, `/.well-known`   |
| Secrets   | `GOOGLE_CLIENT_SECRET`; `BACKSTAGE_VERSIONS_KEY_SECRET`; `BACKSTAGE_VERSIONS_ROOT_KEY` only while used |
| 1Password | root key, key secret, admin key                                                                        |
| Data      | account `unseen` (domain `unseen.co`); one site per internal project, with a default key "Everyone"    |
| Backups   | D1 Time Travel (30 days) for the index; R2 bodies are write-once                                       |

- Keep `BACKSTAGE_VERSIONS_KEY_SECRET` for good: a new value makes every stored
  default key unreadable (each would need rotating).
- URL: workers.dev, because `unseen.co`'s DNS is at GoDaddy and moving the whole
  domain was rejected. A separate Cloudflare domain is a later option; changing
  the URL means changing `DEFAULT_VERSIONS_ENDPOINT` (both copies), the Netlify
  rewrites, the Google redirect URI and releasing.
- Migrations are applied before a deploy. Keep them additive, so a rolled-back
  Worker still runs on the database (rollback restores code, not D1 data).

### Setting up from nothing

From `packages/server`, in PowerShell:

1. `yarn wrangler login`; `yarn wrangler whoami` gives `account_id`.
2. `yarn wrangler d1 create backstage-versions --location weur`,
   `yarn wrangler r2 bucket create backstage-versions --location weur`,
   `yarn wrangler kv namespace create backstage-server-oauth`; put the printed
   ids in `wrangler.toml`.
3. `yarn wrangler d1 migrations apply DB --remote`.
4. `yarn wrangler secret put` for the three secrets. Generate the root key and
   key secret with
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
5. Google OAuth client (web, consent "Internal") with redirect URIs
   `<PUBLIC_ORIGIN>/oauth/callback` and `<worker host>/v1/sign-in/callback`; set
   `GOOGLE_CLIENT_ID` and `PUBLIC_ORIGIN`; `yarn wrangler deploy`, then
   `curl.exe <worker url>/v1/health`.
6. Set `$env:BACKSTAGE_VERSIONS_SERVER` to `<worker url>/v1` and
   `$env:BACKSTAGE_VERSIONS_ROOT_KEY`, then
   `node -r esbuild-register src/cli.ts account create unseen --name "Unseen"`
   (prints the admin key: 1Password) and
   `node -r esbuild-register src/cli.ts account domain add unseen unseen.co`.
7. `yarn wrangler secret delete BACKSTAGE_VERSIONS_ROOT_KEY` and
   `Remove-Item Env:BACKSTAGE_VERSIONS_ROOT_KEY`.
8. On the admin page (Worker root URL, admin key), make sites, allowed origins
   and the agents switch.

Per project: see the guide. The review site sends
`Referrer-Policy: no-referrer`, loads Studio behind `isStudioRequested()`, and
shares keys as `#backstage=bs_site_…`.

## Open questions

- **Workers Free or Paid** (Ash would rather not pay). Measured: a save costs
  about 6.5 ms CPU per MB of request (2 MB: 13 ms), a fetch about 1 ms per MB. A
  request holds both the edited and the built state, so Free's 10 ms covers
  about 700 KB per state, hence `BACKSTAGE_VERSIONS_MAX_BODY_BYTES = "1500000"`
  (fails as `too-large`, not a CPU error). The largest real state files measured
  are far smaller ([audits.md](./audits.md)). If a project nears 700 KB, move to
  Paid ($5/month) and remove the var.

## Follow-ups, not built

In rough order (agreed 2026-12-19):

- A daily Cron Trigger that purges versions deleted over 30 days ago.
- Save version during a preview saves what is shown: exit the preview first.
- **Accept theirs** also sets local-only changes to theirs, reverting them. It
  should apply only to conflicts and remote-only changes.
- Publish the server (with `dist/worker.mjs` and migrations) once a project or
  two has used the hosted Worker.
- Migrate `definitionVersion` in all three states before diffing, when the state
  format next changes.
- The unseen-versions dot on the Versions button.

Deferred or known gaps:

- "Preview with this pick" in the merge dialog: the dialog covers the page.
- Outline folders aren't merged.
- Rate limiting on the versions API: none (WAF rules need a zone, which
  workers.dev isn't). Idea: limit in the Worker, about 120 requests/min per IP.
- Offline cache of fetched versions in the dev server; per-site quotas.
- Public release: storage adapters (Node + SQLite, S3 + Postgres), deploy
  button, Docker image, hosted sign-up and dashboard.
