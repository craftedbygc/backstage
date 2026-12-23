# Getting started with Backstage Lite

Backstage Lite splits **authoring** (AGPL studio-lite, dev only) from **runtime** (Apache core-lite, production).

## Install

```bash
yarn add @unseenco/backstage
```

Everything ships in the one `@unseenco/backstage` package: `core-lite` and `studio-lite` are subpath exports of it, so there is nothing else to install (add `three` if you use Three.js).

## Development: studio-lite + initialize

In your app entry (behind a dev flag or separate dev entry):

```ts
import {getProject, types} from '@unseenco/backstage/core-lite'
import studio from '@unseenco/backstage/studio-lite'

studio.initialize()

const project = getProject('My App')
const sheet = project.sheet('UI')
const obj = sheet.object('Card', {
  x: types.number(0),
  y: types.number(0),
})

obj.onValuesChange((values) => {
  // apply to DOM, canvas, etc.
})
```

Toggle Studio with `Alt`/`Option` + `\` (same as full Studio). Edit props in the Details pane; when you are ready to ship, select the project in the outline and press **Export … to JSON** ([Projects](../manual/projects.md)).

Studio-lite does not offer **Sequence** on props—everything you edit is stored as static overrides.

You don't need the Backstage dev server. It only lets the toolbar's **Publish** button write the JSON into your project for you (without it, Publish on a localhost page downloads the file). To leave it out entirely, so Studio never looks for one, pass `studio.initialize({devServer: false})` and export by hand ([Dev server](../manual/dev-server.md#without-a-dev-server)).

### Optional: let Claude edit values

Claude can edit an open Studio-lite page as it does in full Studio, with [the dev server](../manual/dev-server.md#connect-claude-code) (off until you set `mcp: true`) or [the hosted connector](../manual/remote-versions.md). It can read the project, set static values as a preview you Apply or Discard, select objects, switch [variants](./variants.md) and take screenshots. Its keyframe, easing and playback tools don't work here: they say so, and name what to use instead.

### Optional: load state while authoring

```ts
import projectState from './state.json'

const project = getProject('My App', {state: projectState})
```

Re-export after edits so `state.json` matches what production will load.

## Production: core-lite only

Do **not** import `@unseenco/backstage/studio-lite` in production bundles (for a review site, [load it from the URL](../manual/studio.md#load-studio-from-the-url)). Tree-shake or use separate entries:

```ts
import {getProject} from '@unseenco/backstage/core-lite'
import projectState from './state.json'

const project = getProject('My App', {state: projectState})

project.ready.then(() => {
  // variants + onValuesChange handlers
})
```

The runtime ignores any sequence tracks that might still be present in older JSON; values come from defaults, static overrides, and variant static layers only.

## Export format

Exports use the same **`OnDiskState`** JSON as full Backstage. If the project was animated in full Studio, its keyframes stay in the file as they were: studio-lite only edits static values.

With full core instead of `core-lite`, the page still plays those keyframes. Studio-lite can't edit them, so props that have keyframes are read-only there, and setting one with `studio.transaction()` does nothing.

Pass that file to `getProject('My App', { state })` in production—no migration step.

## Playground demos

In the monorepo playground (`yarn playground`):

| Path | Focus |
| --- | --- |
| `/shared/backstage-lite/` | A DOM payment card with variants, and the saved state it produces |
| `/shared/lite-with-threejs/` | A Three.js scene with the Studio extension |

## Related

- [Variants](./variants.md)
- [Three.js](./three-js.md)
- [Choosing lite or full](./choosing-lite-or-full.md)
