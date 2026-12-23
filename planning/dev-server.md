# Local dev server (`@unseenco/backstage/dev-server`)

Status: v1 built (handler, Vite plugin, `backstage dev` CLI, Studio Publish and
Save to project). How to use it:
[docs/guide/manual/dev-server.md](../docs/guide/manual/dev-server.md). Design
sketch: the "Backstage remote versions & merge UI" canvas (Local dev server
section).

The published package is checked by the `vite-backstage-full-stack` compat test:
it mounts the Vite plugin, calls `/__backstage/health`, requires
`@unseenco/backstage/dev-server` and runs the `backstage` bin.

This file tracks what's left. The docs and the code (`packages/dev-server`,
`backstage/studio/src/devServer`) are the reference for what exists.

## Done for v1

- [x] **Apply & save to project** (merge dialog): apply a merged remote version
      and write the file in one step, then mark the version merged. Built in the
      remote versions merge dialog
      (`backstage/studio/src/remoteVersions/mergeSession.ts`);
      `publishToProject()` now reports whether every file was saved.

## Later: other local jobs

Tracked here so they're not lost:

- [ ] **Offline version cache**: keep remote versions that have been fetched on
      disk, so they can be browsed and merged without network access.
- [ ] **Write exported assets**: put image and other assets next to the state
      file, instead of downloading them with the export.
- [x] **Backups before overwrite**: the dev server copies the old file to
      `.backstage/backups/<projectId>/` (its own `.gitignore`) before each write
      and keeps the newest 10 (`--backups <n>`, `backups` option; `0` = off).
      `packages/dev-server/src/backups.ts`.
- [x] **Project settings**: `PUT /settings` changes the `settings` block of
      `backstage.config.json` (and nothing else in it), for the Project tab of
      Studio's Settings pane. The list and its validation are in `protocol.ts`.
- [x] **Watch the state file**: `/health` reports each file's head revision
      (cached by mtime and size); Studio polls it every 3s while visible and
      offers Load file / Keep my changes, then leaves a notification of the
      choice (after Keep, with Reload from disk)
      (`backstage/studio/src/devServer/diskChanges.ts`,
      `UIRoot/DiskChangeDialog.tsx`). Pages that import the state through Vite
      reload instead.
- [x] **Open in editor (state file)**: outline right-click → Open state file /
      Open in state file. `POST /open/:projectId` finds the object's line
      (`jsonLocate.ts`) and starts the editor (`openInEditor.ts`: `--editor`,
      `BACKSTAGE_EDITOR`/`EDITOR`, the terminal's editor, else one on PATH;
      Windows `.cmd` files through quoted `cmd.exe`).
- [x] **Claude Code setup** (2026-12-23): `claudeCode.ts` reads the local,
      project and user entries from Claude Code's files (worktrees share the main
      checkout's local entry) and writes only through `claude mcp add`;
      `claudeSetup.ts` asks in the terminal, or prints `npx backstage mcp add`.
      Ash chose asking over a config option: that would be committed, and
      change the Claude Code settings of everyone on the project.
- [ ] **Open in editor (code)**: jump to the code that creates an object. Needs
      the `sheet.object()` call site recorded in dev builds (stack trace plus
      source maps).
