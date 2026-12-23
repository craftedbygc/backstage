# Compatibility tests

This setup tests whether the published `@unseenco/backstage` package installs and builds in a minimal consumer project (outside Yarn workspace resolution).

## Fixtures

- **`vite-react18/`** — Vite + React 18 + `@unseenco/backstage` and `@unseenco/backstage/studio` installed from a local Verdaccio registry (primary fixture for 1.0).
- **`vite-backstage-full-stack/`** — Vite + `@unseenco/backstage`, `@unseenco/backstage/studio`, `@unseenco/backstage/threejs` (including `@unseenco/backstage/threejs/extension`), `@unseenco/backstage/gsap`, `@unseenco/backstage/animejs`, `three`, `gsap`, and `animejs`. Runs production `vite build` and a dependency pre-bundle check (same failure mode as `vite dev` / missing `package.json` `exports`), and checks the dev server: the Vite plugin, the CJS entry and the `backstage` bin.

Each fixture has:

- `package/` — standalone npm package (not a workspace member).
- `*.compat-test.ts` — Jest tests (e.g. production `vite build`).

## How to run

1. `yarn test:compat:install` — builds packages, starts Verdaccio, publishes `@unseenco/backstage` to it, runs `npm install` in each `fixtures/*/package`.
2. `yarn test:compat:run` — runs `*.compat-test.ts` under `compat-tests/fixtures/`.

If install fails, check unsatisfiable `dependency` / `peerDependency` in `packages/backstage/package.json` first.

> **Gotcha:** Some bundlers walk `node_modules` into the monorepo. Fixtures are designed to run as isolated installs; if a setup fails only inside the monorepo, try the same `package/` tree outside the repo.
