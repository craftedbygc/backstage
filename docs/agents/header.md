# @unseenco/backstage {{version}}: notes for coding agents

Read this before writing Backstage code. These docs match the installed version;
trust them over memory.

Backstage is a web motion-design library: you declare animatable props in code
(`getProject` → `sheet` → `sheet.object`) and tune values and keyframes in a
visual editor (Studio). It is a **fork of Theatre.js**, with mostly the same API
but **different imports**. It is one npm package with the subpaths below:
`npm i @unseenco/backstage`, plus `three`, `gsap`, `animejs`, `lenis` or `react`
if you use those.

| Theatre.js                 | Backstage                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `@theatre/core`            | `@unseenco/backstage`                                                                                                  |
| `@theatre/studio`          | `@unseenco/backstage/studio` (default export: `studio`)                                                                |
| `@theatre/dataverse`       | `@unseenco/backstage/dataverse`                                                                                        |
| `@theatre/react`           | `@unseenco/backstage/react` (`useVal`, `usePrism`)                                                                     |
| `@theatre/r3f`             | `@unseenco/backstage/threejs/r3f` (`useAutoAdd()`, `<BackstageDevtools />`, [guide](guide/start/react-three-fiber.md)) |
| `@theatre/browser-bundles` | `@unseenco/backstage/browser-bundles/core-and-studio.js`                                                               |

Never import from `@theatre/*`. Gone: `sequence.attachAudio()`, `__actions__`
(use `studio.addDetailsButtons()`) and `studio.createPane()` (use
`studio.panes`).

## Minimal setup: core, with Studio in development only

Studio is AGPL and dev-only. Keep it out of production with a dynamic import:

```ts
import { getProject, types } from '@unseenco/backstage'
import state from './backstage/homepage.json' // saved by Studio; omit until the first save

if (import.meta.env.DEV) {
  const { default: studio } = await import('@unseenco/backstage/studio')
  studio.initialize()
}

const project = getProject('Homepage', { state })
const sheet = project.sheet('Main')
const box = sheet.object('Box', {
  x: 0,
  opacity: types.number(1, { range: [0, 1] }),
})
box.onValuesChange((v) => {
  el.style.transform = `translateX(${v.x}px)`
  el.style.opacity = String(v.opacity)
})
project.ready.then(() => sheet.sequence.play({ iterationCount: Infinity }))
```

Without `{state}`, edits live only in localStorage. Saved values are matched by
sheet id and object key, so don't rename them. See
[projects](guide/build/projects.md) and
[Studio](guide/reference/studio-options.md).

## Features not in Theatre.js

- **[Shorthand props](guide/build/prop-types.md):** plain values and nested
  objects are inferred; use `types.*` for options.
- **[Shared objects](guide/build/shared-objects.md):** `{shared: true}` on
  `sheet.object()` or `autoAddObject()` shares static values across sheets.
- **[Factories](guide/build/object-factories.md):**
  `sheet.factory(name, create)` lets people add objects in Studio.
- **[Animation clips](guide/studio/animation-clips.md):** play one object's
  keyframes on another, a whole sheet on another's timeline
  ([in code](guide/build/playback.md#sheets-played-by-another-sheet)), or move a
  camera along a [path](guide/studio/camera-paths.md) (`types.path()`).
- **[Custom prop types](guide/extend/custom-props.md):** `types.custom()` in
  page code; `definePropEditor()` in `studio.extend({propEditors})` is the
  control.
- **[Sheet variants](guide/build/variants.md):** per-breakpoint values and
  sequences, `sheet.declareSequenceVariants([...])`.
- **[Page mode](guide/build/scroll.md):**
  `project.sheet('Main', {sequenceMode: 'page'})` drives the sequence from
  scroll (0–100); `attachBackstagePageScroll`, `createElementScrollDriver`, and
  `createLenisScrollDriver` from `@unseenco/backstage/lenis`.
- **GSAP / Anime.js:** `@unseenco/backstage/gsap` and `/animejs` put tweens,
  timelines and scroll triggers on the sequence (sheet options `gsap`,
  `animejs`). [GSAP](guide/integrations/gsap.md),
  [Anime.js](guide/integrations/animejs.md)
- **[Visitor controls](guide/build/visitor-controls.md):** `controls([props])`
  from `/controls` lets visitors change props without Studio, with your own
  inputs or the [ready-made](guide/build/visitor-panel.md) `<bs-panel>` from
  `/controls/elements`. `describeProps()` gives types, ranges and options.
  [Which to use](guide/build/visitor-controls.md#which-to-use)
- **core-lite / studio-lite:** `@unseenco/backstage/core-lite` and
  `/studio-lite`, static props and variants only. Don't mix core and core-lite
  in one bundle. [Lite](guide/lite/index.md)
- **[Three.js](guide/integrations/three-js.md):**
  `autoAddObject(object, sheet, {objectKey})` from
  `@unseenco/backstage/threejs`; Studio devtools: `buildExtension` from
  `/threejs/extension` (no default export), registered with
  `studio.extend(devtools.extension)`.
- **[Studio themes](guide/extend/themes.md):** `studio.initialize({theme})` sets
  colours for dark and light, corners, fonts and sizes.
- **[One pane](guide/lite/single-pane.md):** `layout: 'single-pane'` replaces
  Outline and Details; `'details-only'` is Studio for a site's visitors.
- **Page takes the keyboard:**
  [`studio.disableKeyboardShortcuts()`](guide/extend/scripting.md#keyboard).
- **Dev server:** saves Studio's state to your JSON files. Vite:
  `backstageDevServer()` from `@unseenco/backstage/dev-server/vite`; otherwise
  `npx backstage dev`. Map project ids to files in `backstage.config.json`:
  `{"projects": {"Homepage": "src/backstage/homepage.json"}}`.
  [Guide](guide/ship/dev-server.md)
- **Agents in Studio:** `mcp: true` or `--mcp` on the dev server.
  [Guide](guide/agents/what-agents-can-do.md)
- **Studio on a deployed site:** load it only when `isStudioRequested()` from
  `/studio-requested` says so. [Guide](guide/ship/studio-on-a-live-site.md)

## Workflow skills

Before setup, Three.js work, adding panels or prop controls, theming Studio, or
editing it over MCP, read `skills/<name>/SKILL.md` (next to `dist/`):
`backstage-setup`, `backstage-threejs`, `backstage-extension`,
`backstage-theme`, `backstage-studio`.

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
