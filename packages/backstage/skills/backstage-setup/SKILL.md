---
name: backstage-setup
description: Add @unseenco/backstage (a Theatre.js fork) to a web project - install, Studio in development only, the dev server that saves Studio's state to JSON files, a first animated object and sequence, and the agent docs pointer. Use when a project has no Backstage yet, or when Backstage is installed but Studio, the dev server or saved state is not wired up.
---

# Set up Backstage in a project

Reference lives in the installed package. Read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` first: it lists the imports (they differ from Theatre.js) and maps every guide page. This skill is the order of work; the guide pages it names hold the details.

## Steps

1. **Install one package.** `npm i @unseenco/backstage` (or yarn/pnpm). Every `@unseenco/backstage/...` import is a subpath of it. Never install or import `@theatre/*`.

2. **Load Studio in development only.** Studio is AGPL and dev-time only. Import it dynamically behind the bundler's dev flag (`import.meta.env.DEV` in Vite) and call `studio.initialize()` before creating projects. Never import `@unseenco/backstage/studio` statically from code that ships. See `dist/docs/guide/manual/studio.md`.

3. **Create the project, a sheet and an object.** `getProject(id, {state})` → `project.sheet('Main')` → `sheet.object('Key', props)`; apply values in `onValuesChange`. Use shorthand props or `types.*` (`dist/docs/guide/manual/prop-types.md`). Keep the project id, sheet ids and object keys stable: saved values are matched by them.

4. **Map the project to a state file.** Create `backstage.config.json` at the project root: `{"projects": {"<project id>": "src/backstage/<name>.json"}}`.

5. **Run the dev server** so Studio's Publish writes that file:
   - Vite (and Vite-based frameworks): add `backstageDevServer()` from `@unseenco/backstage/dev-server/vite` to `plugins` in `vite.config.*`.
   - Otherwise: run `npx backstage dev` next to the app's dev server.

   See `dist/docs/guide/manual/dev-server.md`.

6. **Load the saved state.** After the first Publish, import the JSON file and pass it as `getProject(id, {state})`. Until then, omit `state`.

7. **Add a sequence if the page animates over time.** Keyframes are made in Studio, not in code. In code, only play it: `project.ready.then(() => sheet.sequence.play())`. For scroll-driven pages, see `dist/docs/guide/manual/sheet-modes.md`.

8. **Point coding agents at the docs.** Run `npx backstage agents`. It writes a marked block into `AGENTS.md` (and `@AGENTS.md` into an existing `CLAUDE.md`).

## Check

- The production build contains no Studio code. Search the build output for `backstage/studio`, or check that the import is dynamic and sits behind the dev flag.
- `npx backstage validate` passes once a state file exists.
- The app type-checks. Imports come from `@unseenco/backstage...` only.

## Don't

- Hand-edit sequences, keyframes, `revisionHistory` or `definitionVersion` in state files. Static values under `staticOverrides` are fine; run `npx backstage validate` after.
- Mix `@unseenco/backstage` and `@unseenco/backstage/core-lite` in one bundle.
- Put remote-versions access keys in client code.
