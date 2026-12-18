# Local dev server (`@unseenco/backstage/dev-server`)

Status: v1 built (handler, Vite plugin, `backstage dev` CLI, Studio Publish and Save to project). How to use it: [docs/guide/manual/dev-server.md](../docs/guide/manual/dev-server.md). Design sketch: the "Backstage remote versions & merge UI" canvas (Local dev server section).

The published package is checked by the `vite-backstage-full-stack` compat test: it mounts the Vite plugin, calls `/__backstage/health`, requires `@unseenco/backstage/dev-server` and runs the `backstage` bin.

This file tracks what's left. The docs and the code (`packages/dev-server`, `backstage/studio/src/devServer`) are the reference for what exists.

## Still to do for v1

- [ ] **Apply & save to project** (merge dialog): apply a merged remote version and write the file in one step. Waits on the remote versions work; reuse `publishToProject()` from `backstage/studio/src/devServer/publish.ts`.
- [ ] **Token without copy-paste**: the CLI could write its `--token` to `.env.local` so Studio picks it up. Today the token is passed to `studio.initialize({devServer: {token}})` by hand.

## Later: other local jobs

Tracked here so they're not lost:

- [ ] **Offline version cache**: keep remote versions that have been fetched on disk, so they can be browsed and merged without network access.
- [ ] **Write exported assets**: put image and other assets next to the state file, instead of downloading them with the export.
- [ ] **Backups before overwrite**: keep the last N state files in `.backstage/backups/` (git-ignored) whenever Publish writes one.
- [ ] **Watch the state file**: tell Studio when the file changes on disk (git pull, branch switch) so it can offer to reload, instead of finding out from the "changed on disk" dialog at Publish time.
- [ ] **Open in editor**: jump from Studio to the state file or the code that creates an object.
