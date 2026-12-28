---
name: backstage-setup
description: Add @unseenco/backstage (a Theatre.js fork) to a web project - install, Studio in development only, the optional dev server that saves Studio's state to JSON files, a first animated object and sequence, and the agent docs pointer. Use when a project has no Backstage yet, or when Backstage is installed but Studio, the dev server or saved state is not wired up.
---

# Set up Backstage in a project

Reference lives in the installed package. Read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` first: it lists the imports (they differ from Theatre.js) and maps every guide page. This skill is the order of work; the guide pages it names hold the details.

## Steps

1. **Install one package.** `npm i @unseenco/backstage` (or yarn/pnpm). Every `@unseenco/backstage/...` import is a subpath of it. Never install or import `@theatre/*`.

2. **Load Studio in development only.** Studio is AGPL and dev-time only. Import it dynamically behind the bundler's dev flag (`import.meta.env.DEV` in Vite) and call `studio.initialize()` before creating projects. Never import `@unseenco/backstage/studio` statically from code that ships. On a deployed review site, use `isStudioRequested()` from `@unseenco/backstage/studio-requested` as the condition. See `dist/docs/guide/reference/studio-options.md`.

3. **Create the project, a sheet and an object.** `getProject(id, {state})` → `project.sheet('Main')` → `sheet.object('Key', props)`; apply values in `onValuesChange`. Use shorthand props or `types.*` (`dist/docs/guide/build/prop-types.md`). Keep the project id, sheet ids and object keys stable: saved values are matched by them.

4. **Decide whether to use the dev server.** It is optional: it only lets Studio's Publish write the state file into the project. Ask the user unless they already said. Skip it when they want a light setup (for example Backstage Lite) or will export state by hand: then pass `studio.initialize({devServer: false})`, skip steps 5 and 6, and tell them to export the JSON from Project details. See `dist/docs/guide/ship/dev-server.md#without-a-dev-server`.

5. **Map the project to a state file** (dev server only). Create `backstage.config.json` at the project root: `{"projects": {"<project id>": "src/backstage/<name>.json"}}`.

6. **Run the dev server** (dev server only) so Studio's Publish writes that file:
   - Vite (and Vite-based frameworks): add `backstageDevServer()` from `@unseenco/backstage/dev-server/vite` to `plugins` in `vite.config.*`.
   - Otherwise: run `npx backstage dev` next to the app's dev server.

   See `dist/docs/guide/ship/dev-server.md`.

7. **Load the saved state.** After the first Publish (or export), import the JSON file and pass it as `getProject(id, {state})`. Until then, omit `state`.

8. **Add a sequence if the page animates over time.** Keyframes are made in Studio, not in code. In code, only play it: `project.ready.then(() => sheet.sequence.play())`. For scroll-driven pages, see `dist/docs/guide/build/scroll.md`. Backstage Lite has no sequences; skip this step there.

9. **Point coding agents at the docs.** Run `npx backstage agents`. It writes a marked block into `AGENTS.md` (and `@AGENTS.md` into an existing `CLAUDE.md`), and installs the `backstage-studio` skill. To let an agent edit the open Studio, turn on `mcp: true` (or `backstage dev --mcp`): see `dist/docs/guide/agents/edit-on-your-machine.md`.

## Check

- The production build contains no Studio code. Search the build output for `backstage/studio`, or check that the import is dynamic and sits behind the dev flag.
- `npx backstage validate` passes once a state file exists.
- The app type-checks. Imports come from `@unseenco/backstage...` only.

## Don't

- Hand-edit sequences, keyframes, `revisionHistory` or `definitionVersion` in state files. Static values under `staticOverrides` are fine (shared objects keep theirs under `sheetsById.$shared`); run `npx backstage validate` after. For a git conflict in `revisionHistory`, run `npx backstage resolve`.
- Mix `@unseenco/backstage` and `@unseenco/backstage/core-lite` in one bundle.
