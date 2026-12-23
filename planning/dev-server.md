# Local dev server (`@unseenco/backstage/dev-server`)

Status: v1 built. Left: the "Later" list.

How to use it:
[docs/guide/manual/dev-server.md](../docs/guide/manual/dev-server.md). The code
is in `packages/dev-server` and `backstage/studio/src/devServer`. Design sketch:
the "Backstage remote versions & merge UI" canvas (Local dev server section).

The published package is checked by the `vite-backstage-full-stack` compat test:
it mounts the Vite plugin, calls `/__backstage/health`, requires
`@unseenco/backstage/dev-server` and runs the `backstage` bin.

## Decisions

- Claude Code setup asks in the terminal (or prints `npx backstage mcp add`)
  rather than being a config option: that would be committed, and change the
  Claude Code settings of everyone on the project (Ash).
- It only reads Claude Code's files, and writes them through `claude mcp add`.

## Later

- **Offline version cache**: keep fetched remote versions on disk, to browse and
  merge them without network access.
- **Write exported assets**: put images and other assets next to the state file,
  instead of downloading them with the export.
- **Open in editor (code)**: jump to the code that creates an object. Needs the
  `sheet.object()` call site recorded in dev builds (stack trace plus source
  maps). Opening the state file is built.
