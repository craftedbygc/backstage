# AGENTS.md

Concise agent-facing notes for the Backstage.js monorepo. Read `CONTRIBUTING.md` for the human-facing version.

## Toolchain

- **Yarn 4** (via `.yarnrc.yml`, `nodeLinker: node-modules`) pinned through `packageManager`. `npm install` won't work — use `yarn`. One install step: `yarn`. TypeScript pinned to `5.3.3` (do not bump casually — multi-project solution build depends on it).
- Yarn doesn't run dependencies' install scripts and won't resolve versions published less than a day ago (both Yarn 4 defaults). If a new dependency needs its install script, allow it with `dependenciesMeta.<name>.built` in the root `package.json`.
- Node **22** in CI and Netlify; the tooling (Vite 8) needs Node 22.12+ locally.
- No separate build/lint/test runner config — orchestration lives in `devEnv/cli.ts` (run via `yarn cli <cmd>`).

## Essential commands (run from repo root)

| Task | Command |
| --- | --- |
| Install | `yarn` (also runs `husky` via `postinstall`) |
| Build all packages | `yarn cli build` |
| Clean build artifacts | `yarn cli build clean` |
| Typecheck all projects | `yarn typecheck` → `tsc --build devEnv/typecheck-all-projects/tsconfig.all.json` |
| Lint (CI mode) | `yarn lint:all --max-warnings 0` (Oxlint, config in `.oxlintrc.json`; takes paths, e.g. `yarn lint:all backstage/studio`) |
| Lint autofix | `yarn lint:all --fix` (one pass; overlapping fixes can need a second run) |
| Unit/integration tests | `yarn test` (`--watch` supported) |
| Single test file | `yarn test path/to/file.test.ts` |
| Tests affected by your changes | `yarn test:changed` (tests that import a file changed since `main`, uncommitted changes included) |
| Unit tests in Lite mode | `yarn test:lite` (only the tests that reach `__BACKSTAGE_LITE__`; one file: set `BACKSTAGE_LITE_TEST=1` and run `yarn test <file>`, then remove the variable) |
| Agent evals | `yarn evals` (needs a signed-in `claude`, uses quota; not in CI; see `devEnv/evals/README.md`) |
| Compat tests | `yarn test:compat:install` then `yarn test:compat:run` (two-step; install runs a local verdaccio) |
| Docs (VitePress) | `yarn docs:dev` / `yarn docs:build` |
| Docs lists from code / pictures of Studio | `yarn docs:sync` / `yarn docs:screenshots [name]` |
| Unified static site (Netlify) | `yarn build:site` → `deploy/` (docs + playground) |
| Dev playground | `yarn playground` (= `yarn workspace playground run serve`, Vite, rebuilds packages on the fly) |
| Release | `yarn cli release x.y.z[-dev|rc.w]` (maintainers only; needs clean git tree) |

CI order (`.github/workflows/ci.yml`): `Build`, `Docs`, `Lint`, `Test`, `Typecheck`, `Compatibility-Tests` — all run in parallel jobs on Node 22. A passing PR must satisfy all six. `Test` runs `yarn test`, then `yarn test:lite`. `Build` also runs `backstage/devEnv/checkLiteBundles.ts`, `devEnv/checkCrossBundleState.ts` and `devEnv/checkPublishedDeclarations.ts`.

## Architecture / package boundaries

Yarn workspaces: `packages/*`, `backstage`, `compat-tests`, `docs`. **All published packages share one version number** (set in root `package.json` and bumped by the release CLI). Release uses fixed-version mode in `devEnv/cli.ts` (not Lerna).

Everything ships as **one npm package**, `@unseenco/backstage`, assembled in `packages/backstage/` (`devEnv/assemble.ts`; its `exports` lists every subpath). The other workspaces are private. Import path → source location:
- `@unseenco/backstage` → `backstage/core/` — runtime animation library (Apache-2.0, ships in user bundles)
- `@unseenco/backstage/studio` → `backstage/studio/` — visual editor (AGPL-3.0, dev-time only)
- `@unseenco/backstage/core-lite`, `/studio-lite` → `index-lite.ts` in `backstage/core/src` and `backstage/studio/src` (manifests in `backstage/core-lite/`, `backstage/studio-lite/`). Same source as the full versions, built with `__BACKSTAGE_LITE__`: static props and variants only. Put sequencing code inside `if (!isBackstageLiteStudio())` (Studio) or `if (!isBackstageLiteMode())` (core), not after an early return, so the build drops it with its imports; `node -r esbuild-register backstage/devEnv/checkLiteBundles.ts` checks that.
- `@unseenco/backstage/lenis` → `backstage/core/src/lenis.ts` — Lenis scroll driver
- `@unseenco/backstage/controls` → `backstage/core/src/controls.ts` — `controls()` and `describeProps()`, for visitors to change props without Studio. Must import neither core nor Studio, since it serves core and core-lite; it reaches the object through the prop's pointer.
- `@unseenco/backstage/controls/elements` → `backstage/core/src/controlsElements/` — `<bs-panel>` and an element per prop type, on top of `controls()`. Only type imports from `controls.ts`, core and Studio. Colours and sizes go through the `--controls-*` variables in `theme.ts`.
- `@unseenco/backstage/studio-requested` → `backstage/core/src/studio-requested.ts` — `isStudioRequested()`, whether the URL asks for Studio. Must import neither core nor Studio.
- `@unseenco/backstage/threejs` → `packages/threejs/` — Three.js helpers + Studio extension (AGPL-3.0). Package root is runtime-only (`autoAddObject`, etc.); Studio `buildExtension` is `@unseenco/backstage/threejs/extension`; React Three Fiber hooks and devtools component are `@unseenco/backstage/threejs/r3f`. When developing this package, read `packages/threejs/AGENTS.md`.
- `@unseenco/backstage/gsap` → `packages/gsap/` — GSAP bridge (AGPL-3.0). When developing it, read `packages/gsap/AGENTS.md`.
- `@unseenco/backstage/animejs` → `packages/animejs/` — Anime.js bridge (AGPL-3.0), same pipeline as `packages/gsap`. When developing it, read `packages/animejs/AGENTS.md`.
- `@unseenco/backstage/dev-server`, `/dev-server/vite` → `packages/dev-server/` — dev server, Vite plugin, MCP endpoint and the `backstage` bin (AGPL-3.0)
- `@unseenco/backstage/dataverse` → `packages/dataverse/` — reactive dataflow (published; API reference generated into VitePress via api-extractor)
- `@unseenco/backstage/react` → `packages/react/`
- `@unseenco/backstage/browser-bundles` → `packages/browser-bundles/`

Non-published: `packages/server` (hosted versions server and MCP connector, a Cloudflare Worker with its own deploy), `packages/playground` (dev harness), `backstage/shared` (`private: true`), `backstage/devEnv`, `compat-tests`, `docs` (`@unseenco/backstage-docs`).

TypeScript path aliases (`tsconfig.base.json`) map `@unseenco/backstage` and `@unseenco/backstage/*` subpaths to source under `backstage/` and `packages/`. Jest uses the same aliases (see `devEnv/getAliasesFromTsConfig.js`). Yarn workspace names use hyphenated scopes (e.g. `@unseenco/backstage-core`, `@unseenco/backstage-gsap`); do not use slashes in `package.json` `name` fields.

## Build / codegen quirks

- `yarn cli build` runs the TypeScript solution build, then each package's own `build` script in parallel. Keep that order: the packages' own `tsc --build` must find everything up to date, or several write the same `dist/*.d.ts` at once and one can read an emptied file. A package's `build` typically emits dist via esbuild (`devEnv/build.ts` per package) plus `api-extractor` for the public API surface. `@unseenco/backstage/dataverse` also runs `build:api-json`.
- `yarn docs:build` runs `docs/scripts/generate-api-reference.mjs` (api-extractor + api-documenter) then VitePress. Generated API markdown lives in `docs/api/` (gitignored).
- Types are emitted with `declarationMap`; consumers in the monorepo still resolve to source via path aliases.
- Published declarations are bundled per entry point (`backstage/devEnv/declarations-bundler/`, rollup-plugin-dts): published subpaths stay imports, everything else `@unseenco/backstage*` is inlined. `devEnv/checkPublishedDeclarations.ts` (CI) fails if any shipped `.d.ts` imports something `exports` doesn't provide, or doesn't type-check with `skipLibCheck: false`.
- `yarn cli build` also writes `packages/backstage/dist/docs/` for coding agents: the guide as plain Markdown, the API Markdown, and `AGENTS.md` (header in `docs/agents/header.md`, file map generated by `devEnv/agentDocs.ts`, capped at 10 KB). The shipped README must use absolute links.
- `yarn docs:build` writes `llms.txt` and `llms-full.txt` into the VitePress output (the `buildEnd` hook in `docs/.vitepress/config.ts`, built by `buildLlmsFiles` in `devEnv/agentDocs.ts`); `yarn build:site` also copies `llms.txt` to the site root. `context7.json` scopes Context7 to `docs/guide`.
- Workflow skills ship from `packages/backstage/skills/<name>/SKILL.md`; `devEnv/skills.test.ts` checks their frontmatter and guide links.

## Docs

- **Change the app, change its page.** `docs/README.md` maps source folders to pages and has the writing rules. Studio pages (`docs/guide/studio/`) have no code; developer pages are in `build/`.
- Shortcuts, settings, MCP tools and command-line help in the guide come from the code: run `yarn docs:sync` after changing one. After changing how part of Studio looks, run `yarn docs:screenshots <name>` for its pictures (`devEnv/docsScreenshots/shots.ts`).
- `yarn test devEnv` fails when a list is behind, a link, heading, demo or picture is missing, or no page mentions a public export (`devEnv/docsCoverage.test.ts`).
- A page's frontmatter (`title`, `order`) puts it in the sidebar; sections are in `devEnv/guideSections.ts`.

## Lint quirks

- Oxlint's type-aware rules run in `tsgolint`, which uses TypeScript 7. It reads each file's nearest `tsconfig.json`, so those can't use options TypeScript 7 removed (`moduleResolution: node`, `baseUrl`). Typecheck and builds still use TypeScript 5.3.3.
- ESLint isn't run, but `eslint` and `@typescript-eslint/eslint-plugin` stay installed because the ESLint plugins that Oxlint loads (`jsPlugins`) need them. Rules specific to this repo are in `devEnv/oxlint/`.
- Measure memory when turning on another `typescript/*` rule: `typescript/no-deprecated` used over 14 GB here and never finished.

## What to run when

- **While working:** the test files next to your change, or `yarn test:changed`.
- **`yarn test:changed` follows imports only.** After changing something tests read as a file (docs, skills, CSS, the playground's file layout), config, `setupTestEnv.ts` or dependencies, run `yarn test`. On `main` itself it sees uncommitted changes only.
- **Once, when the task is finished:** `yarn test`, `yarn typecheck` and `yarn lint:all --max-warnings 0`. Don't repeat them after each step.
- **Only when the change touches it:** `yarn test:lite` (core, Studio), `yarn cli build` and its checks (exports, bundling, public types), `yarn docs:build` (docs, public API comments), compat tests (packaging, dependencies, the dev server's entry points). CI runs all of them.
- A change to docs or planning files alone needs no typecheck, and no tests beyond `yarn test devEnv`.

## Testing quirks

- Jest config picks up `packages/*/src/**/*.test.ts`, `backstage/*/src/**/*.test.ts`, `devEnv/**/*.test.ts`. Compat tests use a **separate** config (`jest.compat-tests.config.js`) — `yarn test` will not run them.
- `moduleNameMapper` rewrites ES-module-only deps (`uuid`, `nanoid`, `lodash-es`, css/svg/png) — if a test fails on a missing ESM export, add the mapping here rather than changing the import.
- `setupFiles: backstage/shared/src/setupTestEnv.ts` is loaded for every unit test.
- **Compat tests** are two-phase: `test:compat:install` spins up verdaccio, publishes a real build, and runs `npm install` in each `compat-tests/fixtures/*/package`. Fixtures: **Vite + React 18** (`vite-react18`); **full stack** (`vite-backstage-full-stack`) — core, studio, threejs extension, `@unseenco/backstage/gsap`, `@unseenco/backstage/animejs`, `three`, `gsap`, and `animejs`, plus the dev server (Vite plugin mounted and health-checked, CJS entry and `backstage` bin).

## Pre-commit hook

`.husky/pre-commit` runs `yarn lint-staged` only (oxlint + prettier).

## Release flow (do not run unless asked)

`yarn cli release x.y.z` (see `devEnv/cli.ts`):
- Valid version shapes: `x.y.z`, `x.y.z-dev.w`, `x.y.z-rc.w`, `x.y.z-beta.w` (regex-enforced).
- Requires a clean git tree; sets `BACKSTAGE_IS_PUBLISHING=1` so packages' `prepublish` guards pass.
- Bumps versions in all `packagesWhoseVersionsShouldBump` (root + each package JSON), builds, commits + tags with the version string, then `npm publish --access public --tag <latest|dev|rc|beta>`.
- `--skip-publish` stops after the commit and tag. Pushing a version tag runs `.github/workflows/publish.yml`, which publishes via npm trusted publishing (OIDC, npm 11.5.1+): `yarn cli build`, `checkPublishedDeclarations.ts`, then `yarn cli publish --tag <dist-tag>`. The tag must equal the `packages/backstage` version. Its `workflow_dispatch` input publishes an already-pushed tag. `yarn cli publish` alone picks the dist-tag from the version.

## Editing animations

- To change animation or prop values (keyframes, easing, static overrides, sequence length), use the `backstage-local` MCP tools, not the files. Call `listSessions` first (load it with ToolSearch if it is deferred), before searching the repo. Edits land as a preview for the user to Apply or Discard in Studio.
- Don't hand-edit or script changes to a playground's `state.json`. If no Studio tab is open, or the tools aren't available, ask the user to open one or connect the server.

## Workflow conventions

- Squash-and-merge preferred for PRs unless history matters (then rebase). Always rebase feature branch onto `main` before merging.
- Core contributors branch from `main` as `feature/<id>`, `hotfix/<id>`, or `docs/<id>` (or the autogenerated GitHub issue branch).
- VSCode task "Typescript watch" runs `yarn typecheck --watch`.
- `packages/playground/src/personal/**` is gitignored — use it for throwaway experiments; `src/shared/<name>/` is the committed playground pattern. Every playground needs an `index.html` that loads its entry script; shared ones also need metadata, a preview image and the shell from `src/kit/` (see `packages/playground/README.md`).

## Cursor Cloud specific instructions

- Standard commands are in the tables above; the update script only runs `yarn` (install) on startup. Build/lint/test/run are not run automatically — run them yourself as needed.
- Node 22 is installed here and works for the full flow (`yarn cli build`, `yarn typecheck`, `yarn lint:all`, `yarn test`, `yarn docs:build`).
- Running the app: `yarn playground` (Vite). It uses port 8082, or the next free one — read the "Local:" URL it prints. Demo pages route as `/<group>/<module>/`, e.g. `/shared/prop-types/` loads the Studio editor controlling DOM elements. New shared demos need the metadata and preview described in `packages/playground/README.md`.
