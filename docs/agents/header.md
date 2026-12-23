# @unseenco/backstage {{version}}: notes for coding agents

Read this before writing Backstage code. These docs match the installed version;
trust them over memory.

Backstage is a web motion-design library: you declare animatable props in code
(`getProject` → `sheet` → `sheet.object`) and tune values and keyframes in a
visual editor (Studio). It is a **fork of Theatre.js**, with mostly the same API
but **different imports**. It is one npm package with the subpaths below:
`npm i @unseenco/backstage`, plus `three`, `gsap`, `animejs`, `lenis` or `react`
if you use those.

| Theatre.js                 | Backstage                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `@theatre/core`            | `@unseenco/backstage`                                                                                                                 |
| `@theatre/studio`          | `@unseenco/backstage/studio` (default export: `studio`)                                                                               |
| `@theatre/dataverse`       | `@unseenco/backstage/dataverse`                                                                                                       |
| `@theatre/react`           | `@unseenco/backstage/react` (`useVal`, `usePrism`)                                                                                    |
| `@theatre/r3f`             | `@unseenco/backstage/threejs/r3f` (`useAutoAdd()`, `<BackstageDevtools />`, [guide](guide/getting-started/with-react-three-fiber.md)) |
| `@theatre/browser-bundles` | `@unseenco/backstage/browser-bundles/core-and-studio.js`                                                                              |

Never import from `@theatre/*`. Gone: `sequence.attachAudio()`, `__actions__`
(use `studio.addDetailsButtons()`) and `studio.createPane()` (use
`studio.panes`).

## Minimal setup: core, with Studio in development only

Studio is AGPL and dev-only. Keep it out of production with a dynamic import:

```ts
import {getProject, types} from '@unseenco/backstage'
import state from './backstage/homepage.json' // saved by Studio; omit until the first save

if (import.meta.env.DEV) {
  const {default: studio} = await import('@unseenco/backstage/studio')
  studio.initialize()
}

const project = getProject('Homepage', {state})
const sheet = project.sheet('Main')
const box = sheet.object('Box', {
  x: 0,
  opacity: types.number(1, {range: [0, 1]}),
})
box.onValuesChange((v) => {
  el.style.transform = `translateX(${v.x}px)`
  el.style.opacity = String(v.opacity)
})
project.ready.then(() => sheet.sequence.play({iterationCount: Infinity}))
```

Without `{state}`, edits live only in localStorage. Saved values are matched by
sheet id and object key, so don't rename them. See
[projects](guide/manual/projects.md) and [Studio](guide/manual/studio.md).

## Features not in Theatre.js

- **Shorthand props:** plain values and nested objects are inferred; use
  `types.*` for options. [Prop types](guide/manual/prop-types.md)
- **Shared objects:** `{shared: true}` on `sheet.object()` or `autoAddObject()`
  shares static values across sheets.
  [Shared objects](guide/manual/shared-objects.md)
- **Factories:** `sheet.factory(name, create)` lets people add objects in
  Studio. [Objects made in Studio](guide/manual/created-objects.md)
- **Animation clips:** play one object's keyframes on another.
  [Animation clips](guide/manual/animation-clips.md)
- **Sheet variants:** per-breakpoint values and sequences,
  `sheet.declareSequenceVariants([...])`.
  [Variants](guide/manual/sheet-variants.md)
- **Page mode:** `project.sheet('Main', {sequenceMode: 'page'})` drives the
  sequence from scroll (0–100); `attachBackstagePageScroll`,
  `createElementScrollDriver`, and `createLenisScrollDriver` from
  `@unseenco/backstage/lenis`. [Sheet modes](guide/manual/sheet-modes.md)
- **GSAP / Anime.js:** `@unseenco/backstage/gsap` and `/animejs` put tweens,
  timelines and scroll triggers on the sequence (sheet options `gsap`,
  `animejs`). [GSAP](guide/extensions/gsap.md),
  [Anime.js](guide/extensions/animejs.md)
- **core-lite / studio-lite:** `@unseenco/backstage/core-lite` and
  `/studio-lite`, static props and variants only. Don't mix core and core-lite
  in one bundle. [Lite](guide/backstage-lite/index.md)
- **Three.js:** `autoAddObject(object, sheet, {objectKey})` from
  `@unseenco/backstage/threejs`; Studio devtools: `buildExtension` from
  `/threejs/extension` (no default export), registered with
  `studio.extend(devtools.extension)`. [Three.js](guide/extensions/threejs.md)
- **Dev server:** saves Studio's state to your JSON files. Vite:
  `backstageDevServer()` from `@unseenco/backstage/dev-server/vite`; otherwise
  `npx backstage dev`. Map project ids to files in `backstage.config.json`:
  `{"projects": {"Homepage": "src/backstage/homepage.json"}}`.
  [Dev server](guide/manual/dev-server.md)
- **Remote versions:** save versions from deployed sites with
  `httpVersionsProvider` (from `/studio`). Never put access keys in a build.
  Gate Studio there with `/studio-requested`.
  [Remote versions](guide/manual/remote-versions.md)

## Workflow skills

Before setup, Three.js or Studio-extension work, or editing Studio over MCP,
read `skills/<name>/SKILL.md` (next to `dist/`): `backstage-setup`,
`backstage-threejs`, `backstage-extension`, `backstage-studio`.

## State file rules

Studio writes the project state JSON: `sheetsById`, `revisionHistory` and
`definitionVersion`.

- You may hand-edit **static values**:
  `sheetsById.<sheet>.staticOverrides.byObject.<objectKey>.<prop>` (and
  `staticOverridesByVariant`). A missing prop has its default. Shared objects
  keep theirs in the sheet `$shared`.
- **Never** hand-edit sequence data (`sequencesById`, `tracksByObject`,
  `trackData`, keyframes, handles), `createdObjects`, `variantObjectOverrides`,
  `revisionHistory` or `definitionVersion`.
- Git conflict in `revisionHistory`: run `npx backstage resolve`.
- After edits run `npx backstage validate [files]`. Schema:
  `dist/schema/project-state.schema.json`.
