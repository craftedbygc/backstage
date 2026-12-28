# Studio

**Studio** (`@unseenco/backstage/studio`) is the visual editor. It appears only
when you call `studio.initialize()`, so keep that behind a development check and
out of production builds:

```ts
if (import.meta.env.DEV) {
  const {default: studio} = await import('@unseenco/backstage/studio')
  studio.initialize()
}
```

Studio bundles its own React 19, separate from your app's, so it works whatever
React your app uses (or none).

> **Studio vs studio-lite:** Full Studio includes the sequencer, keyframes, GSAP
> rows and playback.
> [`@unseenco/backstage/studio-lite`](../backstage-lite/index.md) keeps the
> outline, details, variants and export for static authoring only.

## Load Studio from the URL

On a deployed review site, load Studio only for people who ask for it, so other
visitors never download it. `isStudioRequested()` reads that from the URL. It is
a tiny entry point of its own, without core or Studio in it:

```ts
import {isStudioRequested} from '@unseenco/backstage/studio-requested'
import {getProject} from '@unseenco/backstage'
import state from './state.json'

if (import.meta.env.DEV || isStudioRequested()) {
  const {default: studio} = await import('@unseenco/backstage/studio')
  studio.initialize()
  // studio.extend(…)
}

const project = getProject('Homepage', {state})
```

| URL                                | Studio                                           |
| ---------------------------------- | ------------------------------------------------ |
| `?backstage`, or any value but off | On, and remembered in this browser tab           |
| `#backstage=1`                     | The same (a bare `#backstage` is only an anchor) |
| `?backstage=0`, `false` or `off`   | Off, and forgotten                               |
| No param                           | As it was in this tab; off in a new one          |

Because the tab remembers, Studio stays through reloads and links to other pages
of the site. For another name, pass `isStudioRequested({param: 'review'})` and
use `?review`.

- **It isn't access control.** Anyone can add the param. What protects
  [remote versions](./remote-versions.md#_2-access-keys) is the access key or
  sign-in.
- **Load it before `getProject()`**, as above. A project with `{state}` that
  gets Studio later has already resolved `ready`.
- **Your bundler puts Studio in a separate chunk.** Browsers fetch it only when
  asked, but it is deployed with the site, and Studio is AGPL. To leave it out
  of the public build altogether, add a flag the bundler can resolve. With
  `VITE_REVIEW=1` set only for the review site's build:

  ```ts
  if (
    import.meta.env.DEV ||
    (import.meta.env.VITE_REVIEW && isStudioRequested())
  ) {
  ```

- **Server rendering (Next, Nuxt):** it returns `false` on a server, so call it
  in the browser (in an effect or a client-only component), not while rendering.
- **[Backstage Lite](../backstage-lite/index.md):** the same, importing
  `@unseenco/backstage/studio-lite` instead.
- **React Three Fiber:**
  `{(import.meta.env.DEV || isStudioRequested()) && <BackstageDevtools />}`.

## Options

```ts
studio.initialize({
  accentHex: undefined, // accent for selection, keyframes, playhead (cream)
  collapseOutlineFolders: false, // start outline folders collapsed
  devServer: undefined, // see Dev server
  remoteVersions: undefined, // see Remote versions
  easePresets: undefined, // your own eases, by name
  persistenceKey: 'backstage-0.4', // localStorage prefix
  usePersistentStorage: true, // false: keep nothing in localStorage
  rafDriver: undefined, // share a raf driver with core
})
```

| Option                                   | Does                                                                                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accentHex`                              | CSS hex for Studio's accent palette; every other accent colour is derived from it. Can also be a [project setting](#project-settings).                                 |
| `collapseOutlineFolders`                 | Fallback collapsed state for outline folders ([Runtime lifecycle](./runtime-lifecycle.md#outline-folders)). Can also be a [project setting](#project-settings).        |
| `devServer`                              | Lets **Publish** write state files. Omitted: look on localhost pages only; `true`: always; `false`: never; `{url, token}`: use this one. [Dev server](./dev-server.md) |
| `remoteVersions`                         | Keeps versions on a server, for others to see. [Remote versions](./remote-versions.md)                                                                                 |
| `easePresets`                            | Your own eases for the easing popover, by name ([Your own presets](./sequences.md#your-own-presets)). The project's config file can hold more.                         |
| `persistenceKey`, `usePersistentStorage` | Where (and whether) Studio keeps edits in the browser.                                                                                                                 |
| `rafDriver`                              | A driver from `createRafDriver()`, shared with `@unseenco/backstage` ([Advanced](./advanced.md)).                                                                      |

## Layout

Studio has three panes around your page, and a toolbar across the top.

1. **Outline** — projects, sheets, [variants](./sheet-variants.md), folders and
   objects.
2. **Details** — props of the selected object, sheet or project.
3. **Sequencer** — the timeline: transport, dope sheet and graph editor.

Show and hide each pane from the toolbar or with `Alt`/`Option` + `1`, `2`, `3`
(and `4` for Versions). See [Keyboard & mouse](./keyboard-shortcuts.md).

### Docked and floating

Studio opens **docked**: outline on the left, details on the right, sequencer at
the bottom, and your page shrunk into the space between them so nothing covers
it. Drag the gaps between panes to resize them. Panes from extensions share a
column beside the details, as tabs when there are several; each can also float
over the page.

**Float panels** in the toolbar switches to **floating** mode, where the panes
are cards over your full-size page:

- drag a pane by its title bar; it may go partly off-screen, but its bar stays
  reachable;
- resize from any edge or corner;
- press a pane to bring it to the front;
- close it with the **×** in its bar (the same as the toolbar toggle).

**Dock panels** switches back. Studio remembers your choice in this browser,
until you reset Studio state. Extensions can listen with
`studio.ui.onDockedToggle()` and `studio.ui.onDockedResize()`.

### Fitting your canvas to docked mode

Docked mode shrinks `<body>` into the free space. A canvas that is
`position: fixed`, `100vw` / `100vh`, or sized from `window.innerWidth` still
covers the whole window, so panes would sit on top of it.

`studio.ui.fitDockedCanvas()` fixes that for any canvas: WebGL, 2D, OGL, Pixi.
While docked it resizes the canvas's layout to the docked area and fires one
window `resize` so your own sizing code runs again. Then it calls `onResize`
with the canvas's CSS size. It never changes `canvas.width` or `canvas.height`.
That is your job in `onResize`. It does nothing until Studio docks, and you can
fit several canvases at once.

```ts
const stop = studio.ui.fitDockedCanvas(canvas, {
  overlay: uiLayer, // optional: an element over the canvas that gets events
  onResize({width, height}) {
    const dpr = window.devicePixelRatio
    canvas.width = width * dpr
    canvas.height = height * dpr
    draw()
  },
})

// later: stop() removes everything it added
```

The [Three.js extension](../extensions/threejs.md) does this for you.

### Toolbar

| Where  | Control                            | Does                                                                                                                                         |
| ------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Left   | **Outline**, **Sequencer**         | toggle those panes                                                                                                                           |
| Left   | **Dock panels** / **Float panels** | switch layout                                                                                                                                |
| Left   | **Open in remote mode**            | open the [remote editor window](#remote-editor-window)                                                                                       |
| Left   | **Page size**                      | show the page at a [phone's or tablet's size](#phone-and-tablet-preview)                                                                     |
| Left   | extension controls                 | from [extensions](./authoring-extensions.md)                                                                                                 |
| Centre | breadcrumb                         | the project, sheet and active variant the sequencer shows                                                                                    |
| Right  | **N unsaved changes**              | open the [unsaved changes dialog](#unsaved-changes)                                                                                          |
| Right  | **Save version**                   | keep the state under a name, [on this computer](./dev-server.md#versions-on-this-computer) or as a [remote version](./remote-versions.md)    |
| Right  | **Reset state**                    | clear the browser's copy of the project or Studio's preferences, after confirming                                                            |
| Right  | **Publish**                        | write state files (with the [dev server](./dev-server.md)); without one, on a localhost page, download the file. Never shown on other hosts. |
| Right  | bell                               | [notifications](#notifications)                                                                                                              |
| Right  | account button                     | sign in to the [versions server](./remote-versions.md#sign-in-instead-of-a-key)                                                              |
| Right  | agent button                       | once Claude has connected: its status, and **Disconnect** ([Connect Claude Code](./dev-server.md#connect-claude-code))                       |
| Right  | **Connect Claude**                 | on a remote site you're signed in to, the steps to [connect an agent](./remote-versions.md#connect-an-ai-agent)                              |
| Right  | **Details** / **Versions**         | which right-hand pane shows (Versions with a dev server or remote versions); the chevron hides or shows it                                   |
| Right  | **Settings**                       | open [Settings](#settings) in the right-hand pane                                                                                            |
| Right  | **Hide Studio**                    | hide everything; `Alt`/`Option` + `\` brings it back                                                                                         |

When the window is too narrow, the toolbar drops button labels, a few at a time,
until it fits.

## Outline

- **Order:** objects and folders sort alphabetically (natural numbers, so
  `Box 2` before `Box 10`). Pin objects to the top with `outlineOrder`
  ([Runtime lifecycle — Outline order](./runtime-lifecycle.md#outline-order)).
- **Folders:** `/` in object keys makes folders. Click a folder row to open or
  close it; `Shift` + click to do the same to everything inside it.
- **Filter:** type in **Filter objects** (or press `/` over the pane). Matching
  is fuzzy: the letters must appear in order, so `hdbtn` finds
  `Header / Button`. It matches [type labels](./objects.md#type-label) such as
  `Mesh` too. A matching sheet shows all its objects.
- **Variants:** each sheet lists its variants; click one to make it active. A
  non-default variant lists only the objects overridden in it. Edits to any
  other object [go to `default`](./sheet-variants.md#overriding-an-object).
- **Dots:** a dot on a project, sheet or object means it changed from the saved
  state file.

Right-click an object for:

| Item                                                        | Does                                                                                |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **Reset all to saved**                                      | revert the object to the state file                                                 |
| **Reset all to default**                                    | remove its overrides and tracks in the active variant                               |
| **Copy all values**                                         | start [copying values](#copy-values-between-objects)                                |
| **Open in state file**                                      | jump to it in your editor (dev server only)                                         |
| **Override in variant: …** / **Remove override**            | manage [variant overrides](./sheet-variants.md)                                     |
| **Add to sequence at playhead** / **Remove from sequence**  | [GSAP](../extensions/gsap.md) and [Anime.js](../extensions/animejs.md) objects only |
| **Add animation from…**                                     | play another object's keyframes on it ([Animation clips](./animation-clips.md))     |
| **Duplicate** / **Delete**                                  | objects [made in Studio](./created-objects.md) only                                 |
| **Use shared values** / **Use these values on every sheet** | [shared objects](./shared-objects.md) only                                          |

If your code registers factories, a sheet has a plus beside it to
[add an object](./created-objects.md). Right-clicking the sheet does the same.

Right-click a project for **Open state file** (dev server only).

### Select several objects

- `Ctrl`/`Cmd` + click adds an object to the selection or takes it out.
- `Shift` + click selects every object between the last one you clicked and this
  one.
- `Ctrl`/`Cmd` + click a folder to select the objects in it.

The objects can be on different sheets of one project. Details then shows
[all of them](#several-objects). Right-click any selected object for what works
on them all: the resets, **Paste all values** (after a copy), variant overrides,
and **Duplicate** and **Delete** if they were all made in Studio. Right-clicking
an object outside the selection selects just that one.

### Copy values between objects

1. Right-click the source object → **Copy all values**.
2. Object icons in the outline turn into checkboxes. Tick the objects to paste
   to.
3. Right-click any object → **Paste all values to N checked** (or **Paste all
   values** to paste onto the object you clicked).

Props are matched by path; props the target doesn't have, or has sequenced, are
skipped and counted in the notification. The paste is one undo step. `Escape` or
**Cancel copy** ends copy mode.

## Details

Select an object to edit its props, a sheet to edit its
[sheet props](./sheets.md#sheet-level-props), or a project to **Save … to
project** (dev server) or **Export … to JSON**.

- **Filter:** **Filter properties** (or `/`) narrows the props; a matching group
  shows all its children.
- **Groups:** click a group's title to open it; `Shift` + click opens or closes
  every nested group. `x`/`y`/`z` groups edit inline as three fields.
- **Numbers:** drag to scrub, or click to type. Numbers with a range act as a
  slider; open-ended ones scrub, slower with `Alt`/`Option` held.
- **Colours:** type `#rrggbb` (or `#rrggbbaa`) straight into the field, or click
  the swatch for the picker.
- **⋯ menu:** the object's actions (the same as right-clicking its header).

### Several objects

With [several objects selected](#select-several-objects), Details has a section
for each, and one on top called **Shared props**: the props they all have, with
the same name and type. An edit there changes every object, in one undo step.

- A prop whose values differ shows **Mixed**. Drag a number to move each value
  by the same amount, or type to set them all.
- As with one object, the edit is a keyframe where the prop is sequenced, and a
  static value where it isn't.
- The mark and the right-click menu work on all of them too: sequence, add or
  remove keyframes, make static, reset.
- An object whose prop is driven by an [animation clip](./animation-clips.md) is
  left out. The prop's tooltip says which.

The first three sections start open. `Shift` + click a section's title to open
or close them all. Details lists up to 20 objects, but **Shared props** always
edits the whole selection.

**Shared props** has nothing to do with [shared objects](./shared-objects.md),
which keep the same values on several sheets.

### Prop marks

The mark to the left of each prop says how it's driven:

| Mark      | Means                                                |
| --------- | ---------------------------------------------------- |
| faint dot | static value                                         |
| yellow    | changed from the saved state file                    |
| ring      | set by code at runtime (transient), never saved      |
| diamond   | sequenced; filled when the playhead is on a keyframe |

Hover a static prop's mark and click the diamond to **sequence it**. On a
sequenced prop, click the mark to add or remove a keyframe at the playhead, and
use the arrows that appear around it to jump to the previous or next keyframe.

Right-click a prop for **Sequence**, **Make static**, **Reset to default** and
**Revert to saved value**; groups have the **… all** versions of each. Props of
[shared objects](./shared-objects.md#in-studio) also have **Override on this
sheet**, **Use shared value** and **Use this value on every sheet**.

## Sequencer

- **Transport:** jump to start, previous frame, play, next frame, jump to end,
  loop, zoom, **Graph editor**. Play and loop are off in
  [page mode](./sheet-modes.md), where scroll drives the playhead.
- **Frame rate:** click the `fps` value next to the playhead time to change the
  snapping grid ([Frame rate](./sequences.md#frame-rate)).
- **Filter:** **Filter objects** above the names column (separate from the
  outline's).
- **Names column:** drag its right edge to resize it. Click a folder row to open
  it; `Shift` + click applies to everything under it. Click an object row to
  select the object.
- **Find a prop in Details:** click its row. Details opens the folders it's in
  and scrolls to it if it's out of view. A **Filter properties** text that hides
  the prop is cleared. If the object is one of
  [several selected](#several-objects), they stay selected and its section
  opens.
- **Keyframes:** click one to edit its value; drag to move it (it snaps to other
  keyframes). Click the line between two keyframes to edit the
  [**easing**](./sequences.md#easing): search presets, drag the curve, or switch
  to a spring or a bounce. Drag the bottom edge of the curve to give it more
  room.
- **Select several:** `Shift` + drag a box, across objects too; the view scrolls
  when you reach an edge. `Delete` removes the selection.
- **Animation clips:** drag one to move it, drag its ends to change its speed,
  double-click it to edit its keyframes in place
  ([Animation clips](./animation-clips.md)).
- **Graph editor:** click a prop row's coloured dot to plot its curve, then drag
  keyframes and handles in value and time. `Alt` + drag keeps the neighbouring
  handles' speeds. The list beside the graph names each curve: point at or `Tab`
  to a row to fade the other curves, or remove its curve with the × on the row.
  The × beside **Graph Editor** closes the editor.
- **Ruler:** drag the playhead to scrub, click it to type a time, right-click it
  to **Place marker**. `Shift` + drag in the ruler makes a **focus range**,
  which limits playback and jump to start/end.

Right-click a keyframe for **Copy** and **Delete**, the line between keyframes
for **Name tween**, and empty track space for **Paste Keyframes**.
[Sequences](./sequences.md) covers the workflow.

## Unsaved changes

Studio compares the live state with the state file you passed to
`getProject(id, {state})`. The toolbar shows **N unsaved changes**, the number
of changed props.

Click it to open the **Unsaved changes** dialog:

- every changed prop, with its **Saved** and **Current** value, grouped in a
  tree by project, sheet, folder and object.
  [Animation clips](./animation-clips.md) and
  [objects made in Studio](./created-objects.md) are listed too;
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

Reverting is one undo step. To save the changes instead, **Publish** or export:
[Saving and shipping state](./saving-state.md).

## Notifications

Studio reports results and problems (publish, paste, merges, storage errors,
uncaught errors) as notifications. With the panel closed they appear briefly as
toasts and the bell gets a dot; open the bell to see them all. They stay until
you dismiss or **Clear** them. Some carry actions, such as **Reload from disk**.

## When the state file changes

With the dev server, Studio notices when a state file changes on disk (a
`git pull`, a branch switch) and asks whether to **Load file** or **Keep my
changes**. If you Publish over a file that changed since the page loaded it,
Studio asks before it **Replaces** it. See
[Dev server — Files that change on disk](./dev-server.md#files-that-change-on-disk).

## Phone and tablet preview

The **Page size** button in the toolbar opens a menu: **Full size**, **Tablet**
(820 × 1180) or **Phone** (390 × 844). Your page shows at that size in the
middle of docked Studio, which docks first if it floats. The page is scaled down
when there isn't room, never up. **Rotate** above it turns it on its side.

Drag the preview's right or bottom edge, or the corner between them, to change
its size, or type one above it. The size is kept for you, in
[Settings](#your-settings), until you reset it. There you can also add sizes of
your own. To change or add sizes for everyone on the project, use the
[project settings](#project-settings).

The preview is your page loaded a second time, in a frame, so media queries,
`vw` and `vh`, `innerWidth` and fixed elements are all right for the size.
Edits, the playhead and page scroll stay in step with Studio. So does what you
do in the preview with the [Three.js tools](../extensions/threejs.md): picking
objects, moving them with the gizmo, and orbiting.

- **Variants follow the size.** If your code calls
  [`setActiveSequenceVariant()`](./sheet-variants.md), Studio switches to the
  variant it picks in the preview. You can still pick another in the outline: it
  holds until the size changes.
- **It's a size, not a device.** Touch, pixel ratio and speed are still your
  computer's.
- **It starts fresh.** Open menus and form input don't carry over.
- **Some sites refuse to be framed**, with an `X-Frame-Options` or
  `frame-ancestors` header. Studio tells you, and offers
  [remote mode](#remote-editor-window) instead.

### Pausing the page behind the preview

Both copies of your page run while the preview is open. Studio pauses `<video>`
and `<audio>` elements in the one behind, but only your code can stop its
rendering. Skip drawing while `studio.ui.isPageCovered` is true, and keep
updating the rest, so values stay in step:

```ts
function loop() {
  requestAnimationFrame(loop)
  devtools.update()
  if (studio.ui.isPageCovered) return
  devtools.render((view) => renderer.render(scene, view))
}
```

`studio.ui.onPageCoveredToggle(listener)` tells you when it changes, for sound
you play with Web Audio, say. `<BackstageDevtools />` does this for you in React
Three Fiber.

In the preview's own copy, `isPreviewWindow()` from `@unseenco/backstage`
returns true, for example to leave out analytics.

## Remote editor window

**Open in remote mode** opens your page in a second window with Studio in it,
and hides Studio in the first, so you can edit on one screen and watch the clean
page on another. The window's URL ends in `#backstage-editor` (old `#editor`
links still work). Selection, values, playhead, scroll and Studio state stay in
sync between the two over `BroadcastChannel`, with no changes to your code.
Closing the window brings Studio back in the first one, and it opens next time
with the size and position you left it at.

If your page can't use the
[phone and tablet preview](#phone-and-tablet-preview), or you need touch and
pixel ratio too, open remote mode and turn on your browser's device emulation in
the first window (in Chrome, `F12`, then the **Toggle device toolbar** button).
Studio keeps its full size in the second window. If your code calls
[`setActiveSequenceVariant()`](./sheet-variants.md), pick the matching variant
in Studio too: once a variant has been picked there, the page shows that one,
not the one your code picks for that size.

## Settings

The gear in the toolbar opens Settings where Details and Versions show. Changes
apply at once, and a setting you've changed gets a button that puts its default
back.

### Your settings

The **You** tab is only for you. These are saved in your browser, for the
address you're on, so they also work on a staging site. They aren't undo steps,
and **Reset state** leaves them alone.

| Setting                   | Does                                                                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI scale                  | Sizes everything in Studio, from 80% to 150%. Your page keeps its size. Panes and toolbar controls from [extensions](./authoring-extensions.md) scale too.             |
| Motion                    | **Reduced** keeps Studio's menus and panels from moving, whatever your system says.                                                                                    |
| Tooltips                  | Names and shortcuts when you hover a control.                                                                                                                          |
| Number drag speed         | How fast a number changes when you drag it. Doesn't affect props with a range at both ends, which follow the pointer.                                                  |
| Sequencer scroll wheel    | Whether the wheel scrolls the rows or zooms time. `Ctrl` + wheel does the other.                                                                                       |
| Confirm before publishing | Off: **Publish** writes the state file without asking first. It still asks if the file changed on disk.                                                                |
| New version notices       | Says when a newer `@unseenco/backstage` is on npm. Studio asks the registry at most once a day, only on local pages or with the dev server, and sends no project data. |
| Preview sizes             | What **Page size** offers you for the [phone and tablet preview](#phone-and-tablet-preview): change a size or add your own.                                            |

### Project settings

The **Project** tab is for everyone on the project. With the
[dev server](./dev-server.md) running, changes are saved in
[`backstage.config.json`](./dev-server.md#project-settings), so you can commit
them:

| Setting                  | Does                                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Accent colour            | The same as `accentHex`                                                                                                 |
| Collapse outline folders | The same as `collapseOutlineFolders`                                                                                    |
| Number precision         | Decimal places for numbers, unless the [project or prop](./prop-types.md) sets its own `precision`                      |
| Preview sizes            | What **Page size** offers for the [phone and tablet preview](#phone-and-tablet-preview). Your own sizes win over these. |

A value passed to `studio.initialize()` wins, and its row then says it's set in
your code. Without a dev server, and on deployed sites, these are read-only and
come from your code.

The tab also shows which dev server Studio is connected to and the state file of
each project on the page.

## Clearing persisted browser data

Studio preferences and project data use separate `localStorage` keys. The
toolbar's **Reset state** menu clears either; from code:

```ts
studio.clearStudioState() // layout, zoom and other preferences; keeps your settings
studio.clearProjectState() // the browser's copy of the project; reloads from the state file
```

Studio moves data saved by Theatre.js (`theatre-0.4` keys) to Backstage's keys
the first time it loads.

## API

[Studio API](/api/backstage-studio)
