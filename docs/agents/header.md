# @unseenco/backstage {{version}}: notes for coding agents

Read this before writing Backstage code. These docs match the installed version; prefer them over what you remember.

Backstage is a motion-design library for the web: you declare animatable props in code (`getProject` → `sheet` → `sheet.object`) and tune values and keyframes in a visual editor (Studio). It is a **fork of Theatre.js**, and most of the API keeps Theatre's names, but **the imports differ**. Everything ships in one npm package, `@unseenco/backstage`. The other names below are subpaths of it, not separate installs: `npm i @unseenco/backstage`, plus `three`, `gsap`, `lenis` or `react` only if you use those subpaths.

| Theatre.js | Backstage |
| --- | --- |
| `@theatre/core` | `@unseenco/backstage` |
| `@theatre/studio` | `@unseenco/backstage/studio` (default export is the `studio` singleton) |
| `@theatre/dataverse` | `@unseenco/backstage/dataverse` |
| `@theatre/react` | `@unseenco/backstage/react` (`useVal`, `usePrism`) |
| `@theatre/r3f` | none: use `autoAddObject` from `@unseenco/backstage/threejs` ([R3F guide](guide/getting-started/with-react-three-fiber.md)) |
| `@theatre/browser-bundles` | `@unseenco/backstage/browser-bundles/core-and-studio.js` |
| `theatric` | none |

Never import from `@theatre/*`.

## Minimal setup: core, with Studio in development only

Studio is AGPL and dev-time only. Keep it out of production builds with a dynamic import behind a dev check:

```ts
import {getProject, types} from '@unseenco/backstage'
import state from './backstage/homepage.json' // saved by Studio; omit until the first save

if (import.meta.env.DEV) {
  const {default: studio} = await import('@unseenco/backstage/studio')
  studio.initialize()
}

const project = getProject('Homepage', {state})
const sheet = project.sheet('Main')
const box = sheet.object('Box', {x: 0, opacity: types.number(1, {range: [0, 1]})})
box.onValuesChange((v) => {
  el.style.transform = `translateX(${v.x}px)`
  el.style.opacity = String(v.opacity)
})
project.ready.then(() => sheet.sequence.play({iterationCount: Infinity}))
```

Without `{state}`, edits live only in the browser's localStorage. Object keys and sheet ids are how saved values are matched, so don't rename them casually. See [projects](guide/manual/projects.md) and [Studio](guide/manual/studio.md).

## Backstage-only features (not in Theatre.js)

- **Shorthand props:** plain values (`0`, `'text'`, `true`, nested objects) are inferred; use `types.*` for options. [Prop types](guide/manual/prop-types.md)
- **Sheet variants:** per-breakpoint values and sequences, `sheet.declareSequenceVariants([...])`. [Variants](guide/manual/sheet-variants.md)
- **Page mode:** `project.sheet('Main', {sequenceMode: 'page'})` drives the sequence from scroll (0–100); `attachBackstagePageScroll`, `createElementScrollDriver`, and `createLenisScrollDriver` from `@unseenco/backstage/lenis`. [Sheet modes](guide/manual/sheet-modes.md)
- **GSAP bridge:** `@unseenco/backstage/gsap` puts GSAP tweens and ScrollTriggers on the Backstage timeline. [GSAP](guide/extensions/gsap.md)
- **core-lite / studio-lite:** `@unseenco/backstage/core-lite` and `/studio-lite`, static props and variants only, no sequences. Don't mix core and core-lite in one bundle. [Lite](guide/backstage-lite/index.md)
- **Three.js:** `autoAddObject(object, sheet, {objectKey})` from `@unseenco/backstage/threejs`; the Studio devtools are `buildExtension` from `@unseenco/backstage/threejs/extension` (no default export), registered with `studio.extend(devtools.extension)`. [Three.js](guide/extensions/threejs.md)
- **Dev server:** saves Studio's state straight to your JSON files. Vite: `backstageDevServer()` from `@unseenco/backstage/dev-server/vite`; otherwise `npx backstage dev`. Map project ids to files in `backstage.config.json`: `{"projects": {"Homepage": "src/backstage/homepage.json"}}`. [Dev server](guide/manual/dev-server.md)
- **Remote versions:** save and restore named versions from deployed sites, `httpVersionsProvider` from `@unseenco/backstage/studio`. Never put access keys in a build. [Remote versions](guide/manual/remote-versions.md)

## Workflow skills

`skills/` (next to `dist/`) has step-by-step skills: `backstage-setup`, `backstage-threejs`, `backstage-extension`. Read the matching `skills/<name>/SKILL.md` before those tasks.

## State file rules

The project state JSON is produced by Studio (Publish via the dev server, or export). Top-level keys: `sheetsById`, `revisionHistory`, `definitionVersion`.

- You may hand-edit **static values**: `sheetsById.<sheet>.staticOverrides.byObject.<objectKey>.<prop>` (and `staticOverridesByVariant`). Props at their default are omitted; a missing prop means the default.
- **Never** hand-edit sequence data (`sequencesById`, `tracksByObject`, `trackData`, keyframes, handles), `revisionHistory` or `definitionVersion`. Ask the user to change animation in Studio.
- Keep the file valid JSON and keep sheet ids and object keys in step with the code.
- After editing a state file, run `npx backstage validate` (checks the files in `backstage.config.json`, or the files you name). Errors carry JSON pointers. Schema: `@unseenco/backstage/schema/project-state.json` (`dist/schema/project-state.schema.json`).
