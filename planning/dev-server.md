# Local dev server (`@unseenco/backstage/dev-server`)

Status: planned, not started. Design sketch: the "Backstage remote versions & merge UI" canvas (Local dev server section).

## Why

Studio runs in the browser, so today the only way to get state into the repo is **Export `<projectId>` to JSON** (a download), then replacing the project's state file by hand. A small local server that Studio can talk to lets Studio write the state file directly:

- **Publish** (global toolbar, dev mode): writes the current state of each changed project to its JSON file.
- **Apply & save to project** (merge dialog): applies a merged remote version and writes the file in one step.

Without the dev server, both fall back to the current download.

## Shape

- Core: `createDevStateHandler(config)` returns a web-standard `(Request) => Promise<Response>`, plus `toNodeMiddleware(handler)` for Connect/Express-style servers. Everything else is a thin wrapper around this.
- Standalone: `npx backstage dev` (default `127.0.0.1:4718`), run alongside the app's dev server with `concurrently`. Works with any framework.
- Embedded (no extra process), mounted at `/__backstage` on the app's own dev server:
  - Vite plugin `@unseenco/backstage/dev-server/vite` (`configureServer` + `toNodeMiddleware`). It also covers Nuxt, SvelteKit, Astro and Remix-on-Vite.
  - Next.js: a docs recipe for a catch-all route handler (`app/__backstage/[...path]/route.ts`) that calls the handler and returns 404 unless `NODE_ENV === 'development'`.
  - Webpack dev server / Express: docs recipe using `toNodeMiddleware`.
- Studio finds it at `/__backstage` (same origin) first, then `http://127.0.0.1:4718`, or wherever `studio.initialize({devServer: {url}})` says.
- Config file `backstage.config.json`: `{"projects": {"home": "src/backstage/home.json"}}`.

## Routes (v1)

| Route | Does |
| --- | --- |
| `GET /health` | `{version, projects: [ids]}`; Studio shows the Publish button as "Save to project" when this answers |
| `GET /state/:projectId` | Current file contents (to tell whether the file changed underneath Studio) |
| `PUT /state/:projectId` | Writes the state file for that project; body is `OnDiskState`, pretty-printed on write |

## Security rules

Any website open in the browser can send requests to `localhost`, so:

- Bind to `127.0.0.1` only (standalone); never mounted in production builds (embedded).
- Only ever write files listed in the config. The request names a project id, never a path.
- Check `Origin` against the configured dev origins and `Host` against `localhost`/`127.0.0.1` (blocks DNS rebinding).
- Require a custom header (`X-Backstage-Dev: 1`) so browsers must preflight.
- Optional per-session token: the CLI prints it, or writes it to `.env.local` for Studio to read.

## Later: other local jobs

Not part of v1. Tracked here so they're not lost:

- [ ] **Offline version cache**: keep remote versions that have been fetched on disk, so they can be browsed and merged without network access.
- [ ] **Write exported assets**: put image and other assets next to the state file, instead of downloading them with the export.
- [ ] **Backups before overwrite**: keep the last N state files in `.backstage/backups/` (git-ignored) whenever Publish writes one.
- [ ] **Watch the state file**: tell Studio when the file changes on disk (git pull, branch switch) so it can offer to reload instead of hitting the state conflict dialog later.
- [ ] **Open in editor**: jump from Studio to the state file or the code that creates an object.
