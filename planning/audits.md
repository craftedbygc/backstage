# Audits

Status: both December 2026 audits are acted on. What follows is what was held
back and what needn't be measured again.

## Core, dataverse and obsolete code

Not read in that audit: `propTypes/`, `BackstageSheet.ts`, `packages/server`
internals and the demos.

Performance after the rewrite (Node, production build, every prop animated):

| Scene                  | Before        | After        |
| ---------------------- | ------------- | ------------ |
| 200 objects × 13 props | 16.1 ms/frame | 1.6 ms/frame |
| 20 objects × 61 props  | 4.7 ms/frame  | 0.3 ms/frame |

Rule that came out of it: an object reads all its tracks in one prism; don't
give each track its own prisms and atom writes.

Held back:

- **TypeScript 5.3.3** is pinned. It can't parse the types of
  `@vitejs/plugin-react` 6, so `packages/playground/vite.config.ts` imports that
  package untyped. Import it normally after upgrading.
- **ESLint 10** needs `eslint-plugin-react` and `eslint-plugin-import` to
  support it (Oxlint loads them, so `eslint` stays installed).
- **Jest 30** and **lint-staged 17** (needs Node 22.22+) weren't tried.

## The `state.json` format (2026-12-22)

**Not worth a new format.** Keep the JSON schema and
`definitionVersion: '0.4.0'`. Much of a gzipped file is data production never
reads (mostly random keyframe ids), but the absolute amount is small and startup
isn't limited by the format.

| File (KB, ms)                          | On disk | Minified | gzip | Parse |
| -------------------------------------- | ------- | -------- | ---- | ----- |
| Client site (480 keyframes, the guide) | 347     | 124      | 24.6 | 0.5   |
| Largest Studio-saved (2,912)           | 1,097   | 307      | 38.7 | 0.8   |
| Generated extreme (6,632)              | 3,393   | 1,125    | 208  | 3.1   |
| Core bundle, for scale                 |         | 343      | 73   |       |

- Repeated key names, defaults and paths are what gzip already removes (1–8% of
  the gzipped size each). Keyframe ids are 20–73%; static values, up to 43% on
  the client file, are needed.
- The first value after `getProject` takes 4–16 ms, mostly first-run JavaScript:
  the largest file is as fast as the smallest. Phones weren't measured.
- One keyframe per line cut files 41–56% on disk and the median diff from 53 to
  31 lines. Git now conflicts on neighbouring keyframes, which is right for
  animation. Sorting keys adds almost nothing.
- On the client project, 9 of 11 conflicted merges conflicted only in
  `revisionHistory`.

Built from it: a content hash per revision, so Studio notices a merged or
hand-edited file instead of saving over it (the first load after upgrading has
no hash to compare); `stringifyProjectState()`, one keyframe per line, in Studio
and the dev server (two copies, kept equal by a test); and
`npx backstage resolve`.

Dropped (don't propose again):

- **Dropping editor-only data at build time** (Ash). It would save 15–27%
  gzipped on the client file, with no schema change. It couldn't apply where
  Studio loads (merges need the ids) and only Vite users would benefit.
  Reconsider only if a real state file passes about 100 KB gzipped.
- Shorter ids: only helps new keyframes, 8–29%.
- Leaner JSON, compact columns or binary: 44–93% smaller gzipped, but each needs
  a decoder or new `definitionVersion` and an upgrader, which doesn't exist.
  Binary is no better than compact JSON once compressed.
- One file per sheet: larger in total, async sheets and many files per save. A
  large site can use several projects today.
- Rounding numbers: saves 1–16 points of gzip but changes people's values.

If the schema must change for another reason, build the upgrader first: released
core rejects any other `definitionVersion`, and deployed review sites keep
saving the old shape.
