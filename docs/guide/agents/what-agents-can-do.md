---
title: What an agent can do
order: 5
---

# What an agent can do

An agent connected to Studio can read your animation, change values, keyframes,
timing and easing, and check how the result looks. Its changes are a preview
until you apply them. To connect one, see
[Editing on your machine](./edit-on-your-machine.md).

## Ask for what you want to see

Say it as you would to a colleague. Name the thing and the moment:

- "Fade the title in over half a second"
- "Start each card 0.1s after the one before"
- "Make the logo's entrance ease out more gently"
- "Give the other three cards the same entrance"
- "Make the headline smaller on mobile"
- "Fly the camera higher, and look at the statue from 3 to 6 seconds"

If a request could mean more than one object or prop, the agent is told to ask
which one you mean.

## How a request goes

1. **It reads.** It lists the projects and sheets, finds the props you're
   talking about and reads their keyframes. Nothing changes.
2. **It edits.** The edits for your request join one preview, shown on your page
   as they land. A bar at the top counts them, for example **Claude's preview ·
   3 edits · 1 replaces existing keyframes**. Click it to list them.
3. **It checks.** It reads the values at chosen times, and can take a screenshot
   of the page.
4. **You decide.** **Apply** keeps the edits, as one undo step. **Discard**
   drops them. To change something first, ask: further edits join the same
   preview.

<Shot name="agent-preview" alt="Studio's preview bar, listing an agent's pending edits with Apply and Discard" />

Moving the playhead, playing, selecting and switching variants aren't part of
the preview: they happen at once, so you can see what the agent is looking at.
With no preview pending, those, screenshots and errors show briefly where the
bar would be.

The [unsaved changes dialog](../ship/saving.md#unsaved-changes) tags the changes
an agent made, until you edit them yourself.

## Keep editing

You can keep working during a preview, on the agent's keyframes too. Your own
edits stay whether you apply or discard, and undo takes them back one at a time.

- A keyframe the agent added and you changed counts as yours, so **Discard**
  keeps it.
- If the agent removed a prop's animation and you then set its value,
  **Discard** brings the animation back, with your value as a keyframe at the
  playhead.

## Screenshots

The agent can take a screenshot of the page, now or at a time you name. There's
no permission prompt, but the tab has to be in view.

- Canvases (WebGL, WebGPU and 2D) are exact.
- The HTML around them is redrawn from its styles, so small details can differ.
- Studio's panels are left out. Passwords show as dots.
- Some things can't be captured, such as embedded pages, or images and videos
  from other origins without CORS. The agent is told what's missing.
- With the
  [phone and tablet preview](../studio/page-sizes.md#phone-and-tablet-preview)
  open, the screenshot is still of the full-size page.

## Edits that reach further

- **Variants.** On a sheet with [variants](../studio/variants.md), the agent
  reads and edits the one Studio shows, and can switch to another. The first
  time it changes an object in a variant other than `default`, it overrides the
  object there, as **Override in variant** does. Discard takes that back too.
- **Shared props.** Setting a [shared prop](../build/shared-objects.md) in the
  `default` variant changes it on every sheet that shares it, unless you ask for
  this sheet only.
- **Animation clips.** To reuse an animation, the agent can add an
  [animation clip](../studio/animation-clips.md) instead of copying keyframes.
  Editing keyframes that clips play changes those objects too, and the agent is
  told which. A clip can also play a
  [whole sheet](../studio/animation-clips.md#whole-sheets) on another sheet's
  timeline.
- **Camera paths.** It can change a [camera path](../studio/camera-paths.md) and
  put an object on one. Every clip that plays the path changes with it.

## What it can't do

- **Apply, save or publish.** That's always you.
- **Add or delete objects.** [Add one](../studio/adding-objects.md) yourself,
  then ask the agent to edit it.
- **See or change [sheet props](../build/sheets.md#sheet-level-props).**
- **Pick files.** Image and file props, such as a scene's
  [`environment`](../integrations/three-js.md#environment-maps), are yours to
  set.
- **Make a new camera path.** A developer has to add it in code first.
- **Change your code.** These tools only reach Studio.

On a [Backstage Lite](../lite/index.md) page there's no animation: the agent can
read the project, set static values, select, switch variants and take
screenshots. Its keyframe, easing, clip and playback tools say they don't work
there.

## Tools

### Reading

<!-- sync:tools-read -->

| Tool              | What it does                                                                                                                                                                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listProjects`    | List the Backstage projects on the page with their sheets, sheet instances, object counts, sequence lengths and, where a sheet has them, variants.                                                                                             |
| `describeProject` | Describe a project (or one of its sheets): every object with its props (type, range, default, current value), which props are animated and how many keyframes they have, the sequence length and playhead position, and the current selection. |
| `describeObject`  | Describe one object in full: every prop with its schema, current value and animation.                                                                                                                                                          |
| `findProps`       | Find props by a loose description ("the light strength", "box opacity"), matching object names, prop names and labels.                                                                                                                         |
| `getTrack`        | The keyframes of one animated prop: id, time, value, easing of the tween to the next keyframe.                                                                                                                                                 |
| `sampleValues`    | Computed values of props at given times, including animation clips and any pending preview, without moving the playhead.                                                                                                                       |

<!-- /sync -->

### Editing

<!-- sync:tools-edit -->

| Tool                | What it does                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setStatic`         | Set a prop that is not animated to a value.                                                                                                                            |
| `animateProp`       | Animate a prop with keyframes.                                                                                                                                         |
| `setEasing`         | Set the easing of the tweens of an animated prop: the tweens starting at the given keyframes, or every tween inside a time range, or all tweens when neither is given. |
| `shiftKeyframes`    | Move and/or stretch keyframes in time: new time = origin + (time - origin) * scale + by.                                                                               |
| `deleteKeyframes`   | Delete keyframes of an animated prop: the given ids, those inside a time range, or all of them.                                                                        |
| `setSequenceLength` | Set the length of a sheet's sequence in seconds.                                                                                                                       |
| `clearAnimation`    | Remove a prop's animation and make it static again, at the given value or at its value at the playhead.                                                                |
| `addClip`           | Reuse an animation: play the keyframes of another object, on any sheet, on this object, as a clip on its timeline.                                                     |
| `updateClip`        | Change an animation clip: move it (start), stretch it (duration), play another part of its source (sourceStart, sourceEnd), loop it or change its mode.                |
| `removeClip`        | Remove an animation clip from an object or a sheet.                                                                                                                    |

<!-- /sync -->

### Studio and playback

<!-- sync:tools-ui -->

| Tool          | What it does                                                                           |
| ------------- | -------------------------------------------------------------------------------------- |
| `select`      | Select objects in the Studio outline so the person sees their props.                   |
| `showVariant` | Show another variant of a sheet in Studio, such as "mobile".                           |
| `play`        | Play a sheet's sequence once, optionally only a [from, to] range in seconds.           |
| `pause`       | Pause a sheet's sequence.                                                              |
| `scrub`       | Move a sheet's playhead to a time in seconds.                                          |
| `screenshot`  | See the page in the person's browser, including any pending preview: returns an image. |

<!-- /sync -->

### The preview

<!-- sync:tools-preview -->

| Tool             | What it does                                                            |
| ---------------- | ----------------------------------------------------------------------- |
| `getPreview`     | What is pending in the preview: a summary and the edit calls, in order. |
| `discardPreview` | Drop every pending edit of yours.                                       |

<!-- /sync -->

### Choosing a tab

With several tabs open, the agent works in the one you focused last, and can
pick another.

<!-- sync:tools-session -->

| Tool           | What it does                                                                              |
| -------------- | ----------------------------------------------------------------------------------------- |
| `listSessions` | Open Studio tabs connected to this server (page URL, title, projects, when last focused). |
| `useSession`   | Send the following calls to this Studio tab (a sessionId from listSessions).              |

<!-- /sync -->
