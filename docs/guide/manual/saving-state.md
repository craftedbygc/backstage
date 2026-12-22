# Saving and shipping state

What happens to an edit between Studio and production, and the three ways to get it into your app.

## How saving works

1. **Studio** writes every change to the browser's `localStorage` as you make it. Reloading the page keeps it; another browser or teammate doesn't see it.
2. Your app passes a **state file** to `getProject(id, {state})`. Studio compares the live state against that file and shows the difference as **N unsaved changes** in the toolbar, plus a changed dot on each affected sheet and object in the outline.
3. You write the changes into the state file: **Publish** with the dev server, or **Export** by hand.
4. **Production** loads only the state file. Studio isn't in the build, so nothing reads `localStorage`.

```ts
import {getProject} from '@unseenco/backstage'
import state from './backstage/homepage.json'

const project = getProject('Homepage', {state})

if (import.meta.env.DEV) {
  const {default: studio} = await import('@unseenco/backstage/studio')
  studio.initialize()
}
```

Until the first save there's no file: leave `{state}` out and edits live only in the browser.

## Review changes

Click **N unsaved changes** in the toolbar to open the unsaved changes dialog. It lists every changed prop, grouped by sheet and object, with the saved value next to the current one. Revert one change, a whole object, or everything. See [Studio — Unsaved changes](./studio.md#unsaved-changes).

In the Details pane, right-click a prop for **Revert to saved value**.

## Publish

Best for most projects. Map project ids to files once:

```json
// backstage.config.json
{"projects": {"Homepage": "src/backstage/homepage.json"}}
```

Run `npx backstage dev`, or add `backstageDevServer()` to your Vite config. **Publish** in the toolbar now writes every changed project straight into its file, keeps a backup of the old one, and asks first if the file changed on disk. Commit the JSON like any other source file. Full setup: [Dev server](./dev-server.md).

## Export

Select the project in the outline. The Details pane shows **Export … to JSON**, which downloads the state file, plus a `<project>.assets.zip` when the project uses [image props](./assets.md). Replace the file in your project with it.

Without a dev server, **Publish** on a localhost page does the same download.

From code, `studio.createContentOfSaveFile(projectId)` returns the same JSON, for example to post it to your own backend.

## Merge branches

When two branches both saved a state file, git usually merges the animation data, since each keyframe is on its own line. It almost always reports a conflict in `revisionHistory`, because every save adds an id at the top of that list. Resolve it with:

```sh
npx backstage resolve
```

It keeps both sides' revisions and puts a new one on top, so Studio then asks each of you whether to use the merged file or keep what's in your browser. If git couldn't merge some of the animation data either, it changes nothing and tells you where to look.

If you format JSON with Prettier, add your state files to `.prettierignore`. Otherwise it splits the keyframes up again after every save.

## Edit the file by hand

Static values under `staticOverrides` are safe to change by hand. Leave `revisionHistory` alone. When Studio next loads the file, it uses your edit, or asks which to keep if the browser has unsaved changes.

## Collect edits from a deployed site

When clients or designers review on staging, turn on [remote versions](./remote-versions.md). They press **Save version** on the deployed page; you open **Versions** locally, preview a version, and merge it into your state, then Publish as usual.

## Check state files

```sh
npx backstage validate
```

Validates every state file in `backstage.config.json` against the state JSON Schema, for CI or after hand edits ([Validate state files](./dev-server.md#validate-state-files)).

## Start over

The toolbar's **Reset state** menu clears what Studio keeps in the browser:

- **Reset project state…** drops the browser's copy of the project, so Studio reloads it from the state file.
- **Reset studio state…** resets the panel layout, sequencer zoom and other preferences, and keeps the animation data.

The same from code: `studio.clearProjectState()` and `studio.clearStudioState()`.
