# AI support, side 1: coding agents using Backstage as a dependency

Plan, 2026-12-20. Status: built and merged into `main`. The background and evidence are in `planning/ai-support.md`.

**Goal:** an agent (Claude Code, Codex, Cursor) in a consumer project with `@unseenco/backstage` installed writes correct Backstage code first time. That means:
- real types
- version-matched docs it knows where to find
- no Theatre.js imports
- no hand-edits that silently break state files

**Out of scope here:**
- the MCP server (`backstage mcp`), which waits on the side 2 action layer
- anything inside Studio

## Phases

Each phase is its own commit (or PR), in this order. Each must leave `yarn typecheck`, `yarn lint:all --max-warnings 0`, `yarn test` and `yarn cli build` green.

### 1. Fix the published type declarations (blocker)

**The symptom.** In `packages/backstage/dist/core/index.d.ts` and `dist/studio/index.d.ts`, the built files import internal monorepo paths that consumers can't resolve. Some examples:
- `@unseenco/backstage/sheets/BackstageSheet`
- `@unseenco/backstage/projects/BackstageProject`
- `@unseenco/backstage/sequences/BackstageSequence`
- `@unseenco/backstage/studio/BackstageStudio`
- `@unseenco/backstage/studio/Scrub`
- `@unseenco/backstage/studio/UI/UI`

**Where to look.** The declarations bundler is `backstage/devEnv/declarations-bundler/rollup.config.js` (rollup-plugin-dts plus `@rollup/plugin-alias`). It means to inline every `@unseenco/backstage*` id (`external` returns false), so the alias resolution for these deep subpaths is the likely fault. Also check:
- that the `dist` being inspected is fresh (run `yarn cli build` first)
- how `packages/backstage/devEnv/assemble.ts` copies the declarations
- the other entry points: `threejs`, `threejs/extension`, `gsap`, `react`, `dataverse`, `dev-server`, `core-lite`, `studio-lite`, `getStudio`, `propEditors/*`

**Steps:**
1. **Reproduce first.** Add a type check to the compat tests that fails today. Either:
   - a `tsconfig` in a fixture with `skipLibCheck: false`, plus a small `.ts` file that uses `getProject`, `sheet.object`, `types.*`, `sheet.sequence.play`, `studio.initialize`, `studio.transaction` and `studio.extend`, and asserts the types aren't `any` (for example a `// @ts-expect-error` on a wrong-typed prop); or
   - a script that resolves every `import ... from '@unseenco/backstage/...'` in `dist/**/*.d.ts` against the package `exports`.

   The script works without verdaccio, so prefer it as a unit test under `devEnv/`, and also add the fixture check.
2. **Fix the bundler** so that no `.d.ts` in `dist` imports a specifier that `exports` doesn't provide.
3. **Stop shipping test declarations.** Exclude `*.test.d.ts` (for example `dist/threejs/*.test.d.ts`) from the package. This could be the assemble step or a `files` negation.

**Done when:** the resolution check passes for every entry point, and the fixture type-check passes with `skipLibCheck: false`.

### 2. Clean up stale references an agent would copy

- **Unify doc URLs in TSDoc** on the real docs site (`backstage.unseen.co/docs/...`). Grep `backstagejs.com` across `backstage/` and `packages/`. Hits include `getProject` and `onChange` in core, and the validation error in `backstage/core/src/coreExportsShared.ts`.
- **Fix the `@theare/core` typo** in the `createRafDriver` example. Grep `@theatre/` and `theare` in shipped source, and leave only the migration code that reads legacy storage keys.
- **Fix the README links.** The shipped README (copied from the repo root) links to `./CHANGELOG.md`, `./backstage/core/README.md` and `./AGENTS.md`, none of which ship. Either ship the targets or point the links at the docs site. The root `AGENTS.md` is for contributors, so don't ship it as-is.
- **Fill the TSDoc gaps agents hit most:**
  - all of `packages/gsap`'s public API
  - the page-scroll helpers (`attachBackstagePageScroll`, `createElementScrollDriver`, and so on)
  - the `types.*` prop constructors: a one-line summary plus an `@example` each

### 3. Ship version-matched docs and an agent index in the package

This follows the Next.js pattern: docs inside the package, plus a short index that agents keep in context.

1. **Generate `dist/docs/` at build time** (in `assemble.ts`, or a script it calls):
   - `dist/docs/guide/**`: copy `docs/guide/**/*.md`. Strip VitePress-only syntax (frontmatter that isn't useful, `:::` containers turned into plain blockquotes, Vue components). Rewrite links between docs to relative `.md` paths.
   - `dist/docs/api/**`: the api-documenter Markdown from `docs/scripts/generate-api-reference.mjs`. Reuse that script, and don't run it twice when the docs build already ran it. Add the entry points it currently misses, at least `threejs/extension`.
2. **Write `dist/docs/AGENTS.md`**, the index. Generate it, but keep a hand-written header in the repo (for example `docs/agents/header.md`). Keep it to about 8 KB, because the evals favour a compact index that stays in context over long docs. Contents:
   - **What Backstage is**, in one paragraph. It is a fork of Theatre.js, **and the imports differ**. Map each old import to the new one:
     - `@theatre/core` → `@unseenco/backstage`
     - `@theatre/studio` → `@unseenco/backstage/studio`
     - `@theatre/r3f` and other Theatre extensions → the Backstage subpath that replaces each one, or a note that it has none
   - **The minimal correct setup**, for core plus Studio in dev only, with how to keep Studio out of production builds.
   - **Backstage-only features** Theatre-trained models won't know, one line each with a link:
     - `types.*` shorthand
     - variants
     - `sequenceMode: 'page'` and page scroll
     - the gsap bridge
     - `core-lite` and `studio-lite`
     - the three.js `autoAddObject` and `/threejs/extension`
     - the dev server (`backstage dev`, `/dev-server/vite`, `backstage.config.json`)
     - remote versions
   - **State file rules:** the file is produced by Studio. Static overrides may be hand-edited. Never hand-edit `sequence` tracks, keyframes or `revisionHistory`. Always run `backstage validate` after any edit (phase 5).
   - **A file map** of `dist/docs` with one line per page, so the agent knows which file to open.
3. **Add `docs` to `files`** in `packages/backstage/package.json` if it isn't covered by `dist/**`. Check `npm pack --dry-run` to confirm the output and the tarball size.

### 4. `backstage agents` command

- **Add an `agents` subcommand** to the existing CLI in `packages/dev-server/src/cli.ts`. Today it only accepts `dev`, so add a dispatcher. The `bin` name stays `backstage`.
- **Default behaviour, run from the consumer's project root:**
  - Create or update `AGENTS.md` with a marked block (`<!-- BEGIN @unseenco/backstage -->` … `<!-- END @unseenco/backstage -->`). The block:
    - says the project uses Backstage
    - says to read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` before writing Backstage code
    - names the installed version
  - Rerunning replaces only the block and is idempotent.
  - If `CLAUDE.md` exists and doesn't already import AGENTS.md, add `@AGENTS.md` to it. If neither file exists, create `AGENTS.md` only and print a hint about `CLAUDE.md`.
  - Flags:
    - `--check`: exit non-zero if the block is missing or names a different version. Useful in CI or a postinstall hint.
    - `--print`: write the block to stdout only.
- **Do not add a `postinstall` that writes files.** Print a one-line hint from `backstage dev` startup if the block is missing.
- **Tests:** unit tests next to `cli.ts` in the style of `envFile.test.ts`, covering create, update, idempotence, `--check` and the CLAUDE.md import.

### 5. State JSON Schema and `backstage validate`

- **Generate a JSON Schema** for the on-disk project state from `backstage/core/src/projects/store/storeTypes.ts` and `store/types/SheetState_Historic.ts`. Use a TS-to-JSON-Schema generator at build time, or hand-write it with a test that keeps it in step with the types. Ship it as `dist/schema/project-state.schema.json` and add an `exports` entry `./schema/project-state.json`.
- **Add `backstage validate [file...]`**, defaulting to the projects in `backstage.config.json`. It checks:
  - the file against the schema
  - `definitionVersion` is supported
  - every keyframe id is unique within its track, `trackData` matches `tracksByObject`, and handles are numbers in range
  - `revisionHistory` is non-empty

  It prints errors as JSON-pointer paths and exits non-zero on failure.
- **Reuse the validator in the dev server's `PUT /__backstage/state/:id`.** Today that route checks only top-level keys. Reject with 400 and the same messages.
- **Document both** in `docs/guide/manual/dev-server.md` and in the agent index.

### 6. Workflow skills

Ship `skills/<name>/SKILL.md` inside the package, using the Agent Skills format: frontmatter with `name` and `description`, then the steps. Make them installable two ways:
- TanStack Intent: add the `tanstack-intent` keyword and include `skills/` in `files`
- `npx skills add`

Keep them to **three workflows**, each referring to `dist/docs` and not repeating reference text:
- `backstage-setup`: install, core plus Studio in dev only, dev server via the Vite plugin, `backstage.config.json`, first object and sequence, then `backstage agents`
- `backstage-threejs`: `autoAddObject`, materials, the Studio extension, camera
- `backstage-extension`: writing a Studio extension (toolbars, panes)

The `backstage agents` command (phase 4) should mention the skills and how to install them, and not install them itself.

### 7. Docs-site extras (cheap)

- **Add `llms.txt`** to the VitePress build, generated from the same index as the agent AGENTS.md but with absolute docs-site URLs.
- **Add `llms-full.txt`**, the concatenated guide and API Markdown. It is emitted to `deploy/docs/`. Check `yarn build:site`.
- **Add `context7.json`** at the repo root, scoped to `docs/guide` and the generated API. Submitting to Context7 is Ash's call: note it in the summary and don't submit.

## Verification at the end

- `yarn cli build`, then `npm pack --dry-run` in `packages/backstage`. Confirm:
  - `dist/docs/AGENTS.md`, `dist/schema/…` and `skills/` are listed
  - no `*.test.d.ts` is listed
  - the size change is reasonable
- `yarn test`, `yarn typecheck` and `yarn lint:all --max-warnings 0`.
- `yarn test:compat:install && yarn test:compat:run`. The type-check from phase 1 must pass.
- **Manual smoke test** in a scratch folder outside the repo:
  - install the packed tarball
  - run `npx backstage agents`
  - check the block, then rerun it (no diff)
  - run `npx backstage validate` on a playground state file and on a deliberately broken one
- **Optional agent eval.** In that scratch project, give a fresh Claude Code session "add a Backstage-animated fade to this element with Studio in dev". Check it imports from `@unseenco/backstage`, keeps Studio out of production, and type-checks. Note the result in the summary.

## Not in this plan

- `backstage mcp`. It waits on the side 2 action layer; see `planning/ai-support-side2-plan.md`.
- Publishing a release. Don't run `yarn cli release`.
