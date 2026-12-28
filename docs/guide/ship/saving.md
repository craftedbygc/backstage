---
title: Saving and shipping
order: 1
---

# Saving and shipping

What happens to an edit between Studio and production, and how to get it into
your app.

## How saving works

1. **Studio** writes every change to the browser's `localStorage` as you make
   it. Reloading the page keeps it; another browser or teammate doesn't see it.
2. Your app passes a **state file** to `getProject(id, { state })`. Studio
   compares what's in the browser against that file.
3. You write the changes into the state file: **Publish** with the dev server,
   or **Export** by hand.
4. **Production** loads only the state file. Without Studio, nothing reads
   `localStorage`.

## The state file

One JSON file per project. It holds the values you changed (`staticOverrides`),
the keyframes and tracks of each sheet, and a `revisionHistory` that lets Studio
tell which saves the file builds on. Commit it like any other source file.

To load it, import it and pass it to the project:

```ts
import { getProject } from '@unseenco/backstage'
import state from './backstage/homepage.json'

const project = getProject('Homepage', { state })

if (import.meta.env.DEV) {
  const { default: studio } = await import('@unseenco/backstage/studio')
  studio.initialize()
}
```

Until the first save there's no file: leave `{ state }` out and edits live only
in the browser. There's no import button in Studio; loading a file is this code.
More on project state: [Projects](../build/projects.md#state).

## Unsaved changes

When the state in the browser differs from the file, the toolbar shows **N
unsaved changes** (the number of changed props), and the outline marks each
changed sheet and object with a dot. Without `state` there's nothing to compare
against, so neither shows.

Click the count to open the **Unsaved changes** dialog:

- every changed prop, with its **Saved** and **Current** value, grouped in a
  tree by project, sheet, folder and object.
  [Animation clips](../studio/animation-clips.md) and
  [objects made in Studio](../build/object-factories.md) are listed too;
- click a tree node to narrow the list to it, filter with **Filter changes**, or
  show only **Values** or **Keyframes**;
- select a change to see what happened (for example, an override that was
  removed);
- changes an agent made have an **Agent** tag, and **Agent** in the toolbar
  shows only those. The tag stays after you Apply the agent's preview, through
  undo, redo and a reload. It goes when you edit the prop yourself (for an
  animated prop, any of its keyframes), revert it, or the change is saved;
- **Revert this change** on a row, or **Revert all** (or **Revert N shown
  changes** when filtered), which asks first.

Reverting is one undo step. In the Details pane you can also right-click a prop
for **Revert to saved value**.

## Publish

Best for most projects. Map project ids to files once, in
[`backstage.config.json`](../reference/config-file.md):

```json
{ "projects": { "Homepage": "src/backstage/homepage.json" } }
```

Then run `npx backstage dev`, or add `backstageDevServer()` to your Vite config.
**Publish** in the toolbar writes every changed project into its file and keeps
a backup of the old one. Full setup: [Dev server](./dev-server.md).

<Shot name="publish" alt="Studio asking before it publishes over the project's state file" />

Publish writes the state files only. If you uploaded images or files in Studio,
[export](#export) once to get them.

The confirmation can be turned off with **Confirm before publishing** in
Studio's [settings](../studio/settings-and-layout.md#settings).

## Export

Select the project in the outline. The Details pane has **Export … to JSON**,
which downloads the state file, plus a `<project>.assets.zip` when the project
uses [image props](../build/assets.md). Replace the file in your project with
it.

Without a dev server, **Publish** on a localhost page does the same download.

From code, `studio.createContentOfSaveFile(projectId)` returns the same JSON,
for example to post it to your own backend.

## When the file changed on disk

A `git pull` or a branch switch can change the state file while the browser
still has your own edits. Studio asks which to keep rather than choosing for
you:

- **When the page loads**, if your edits aren't based on the file: **Keep my
  changes** or **Use saved changes**.
- **While the page is open**, with the dev server: **Load file** or **Keep my
  changes** ([details](./dev-server.md#files-that-change-on-disk)).
- **When you Publish** over a file that changed: Studio asks before **Replace
  file**.

<Shot name="conflict" alt="Studio asking which state to keep after the state file changed" />

<DemoLink name="publishing">
  See the file change as you edit, then play the teammate who changed it first.
</DemoLink>

## Merge branches

When two branches both saved a state file, git usually merges the animation
data, since each keyframe is on its own line. It almost always reports a
conflict in `revisionHistory`, because every save adds an id at the top of that
list. Resolve it with:

```sh
npx backstage resolve
```

It keeps both sides' revisions and puts a new one on top, so Studio then asks
each of you whether to use the merged file or keep what's in your browser. If
git couldn't merge some of the animation data either, it changes nothing and
tells you where to look.

If you format JSON with Prettier, add your state files to `.prettierignore`.
Otherwise it splits the keyframes up again after every save.

## Edit the file by hand

Static values under `staticOverrides` are safe to change by hand. Leave
`revisionHistory` alone. When Studio next loads the file it uses your edit, or
asks which to keep if the browser has unsaved changes.

## Check state files in CI

```sh
npx backstage validate
```

It checks every state file listed in `backstage.config.json` against the state
schema and exits non-zero on errors
([Validate state files](../reference/cli.md#validate-state-files)).

## Start over

The toolbar's **Reset state** menu clears what Studio keeps in the browser:

- **Reset project state…** drops the browser's copy of the project, so Studio
  reloads it from the state file.
- **Reset studio state…** resets the panel layout, sequencer zoom and which
  panels are open. It keeps your settings and animation data.

The same from code: `studio.clearProjectState()` and
`studio.clearStudioState()`.
