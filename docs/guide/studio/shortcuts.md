---
title: Keyboard and mouse
order: 14
---

# Keyboard and mouse

Studio's tooltips show each shortcut the way your computer writes it. To see
them in Studio, press `?`, or open **Settings** and press **View** next to
**Keyboard shortcuts**. The list leaves out what this Studio doesn't have, and
marks the shortcuts your site has turned off. It doesn't include the keys of
extensions, such as those of the 3D view below, or what you can do with the
mouse.

<Shot name="shortcuts" alt="The Keyboard shortcuts dialog, listing the Studio-wide and sequencer shortcuts with their keys" />

## Studio-wide

Undo, redo and hide / show Studio work wherever focus is, except in a text
field. The others work when focus is inside Studio or on nothing in particular
(the page body), so a focused control on your own page keeps its keys.

<!-- sync:shortcuts-global -->

| Action                        | Keys                                                        |
| ----------------------------- | ----------------------------------------------------------- |
| Undo                          | `Ctrl`/`Cmd` + `Z`                                          |
| Redo                          | `Ctrl`/`Cmd` + `Shift` + `Z` or `Ctrl` + `Y` (not on a Mac) |
| Hide or show Studio           | `Alt`/`Option` + `\`                                        |
| Filter the pane               | `/`                                                         |
| Show keyboard shortcuts       | `?`                                                         |
| Show or hide the outline      | `Alt`/`Option` + `1`                                        |
| Show or hide the sequencer    | `Alt`/`Option` + `2`                                        |
| Show or hide the details pane | `Alt`/`Option` + `3`                                        |

<!-- /sync -->

- `/` goes to the filter of the pane under the pointer, or else the first one on
  screen.
- `Alt`/`Option` + `3` shows Details if Settings is in its place.

## Sequencer

<!-- sync:shortcuts-sequencer -->

| Action                                    | Keys                           |
| ----------------------------------------- | ------------------------------ |
| Play or pause                             | `Space`                        |
| Previous frame                            | `←`                            |
| Next frame                                | `→`                            |
| Jump to start                             | `Home`                         |
| Jump to end                               | `End`                          |
| Previous keyframe                         | `Shift` + `←`                  |
| Next keyframe                             | `Shift` + `→`                  |
| Move selected keyframes back 1 frame      | `Alt`/`Option` + `←`           |
| Move selected keyframes forward 1 frame   | `Alt`/`Option` + `→`           |
| Move selected keyframes back 10 frames    | `Alt`/`Option` + `Shift` + `←` |
| Move selected keyframes forward 10 frames | `Alt`/`Option` + `Shift` + `→` |
| Delete selected keyframes                 | `Delete` or `Backspace`        |

<!-- /sync -->

While the sequencer is [filtered](./sequencer.md#find-your-way-around),
`Shift` + `←` / `→` and the previous / next keyframe buttons only visit
keyframes on the rows the filter shows, collapsed ones included.

Moving keyframes works like dragging them: a track's keys stop together at the
start and end of the sequence, and replace any key they land on. Each press is
one undo step.

Frame and keyframe stepping act on the selected sheet's sequence. In
[page mode](../build/scroll.md#page-mode) the arrows belong to the page's own
scrolling.

A developer can leave `Space`, or every shortcut, to the page:
[Keyboard](../extend/scripting.md#keyboard).

## Dope sheet

| Action                                                      | Input                                                                                                                                                                               |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Select keyframes (across objects)                           | `Shift` + drag; the view scrolls when you reach an edge                                                                                                                             |
| Clear the selection                                         | `Shift` + click empty space                                                                                                                                                         |
| Trim an [animation clip](./animation-clips.md)              | `Alt`/`Option` + drag its end                                                                                                                                                       |
| Wait at a point of a [path](./camera-paths.md)              | `Alt`/`Option` + drag its dot                                                                                                                                                       |
| Cancel copying values                                       | `Escape`                                                                                                                                                                            |
| Context menu                                                | Right click                                                                                                                                                                         |
| Place marker at playhead                                    | Right click the playhead                                                                                                                                                            |
| Create focus range                                          | `Shift` + drag in the sequencer header                                                                                                                                              |
| Zoom                                                        | `Ctrl`/`Control` + scroll (or pinch), or the transport's zoom slider. **Sequencer scroll wheel** in the [settings](./settings-and-layout.md#settings) can make the plain wheel zoom |
| Move the playhead                                           | Drag empty space in the sequencer                                                                                                                                                   |
| Pan horizontally                                            | `Shift` + scroll                                                                                                                                                                    |
| Pan                                                         | Drag with the middle mouse button                                                                                                                                                   |
| Keep handle speeds while dragging a keyframe (graph editor) | `Alt`/`Option` + drag                                                                                                                                                               |

## 3D view

With the [orbit camera](./viewport.md#scene-camera-and-orbit-camera) on and the
pointer over the scene. A developer can turn these keys off.

| Action                                  | Keys     |
| --------------------------------------- | -------- |
| Frame the selection                     | `F`      |
| Move handles                            | `W`      |
| Rotate handles                          | `E`      |
| Scale handles                           | `R`      |
| End isolation, then clear the selection | `Escape` |

`W`, `E` and `R` also turn the transform controls on.

Also in the scene:

| Action                                                                | Input                              |
| --------------------------------------------------------------------- | ---------------------------------- |
| Add an object to the selection, or take it out                        | `Ctrl`/`Cmd` or `Shift` + click it |
| Snap while dragging a handle (or stop snapping, if Snap is on)        | hold `Shift`                       |
| Add a point to a [camera path](./camera-paths.md)                     | double-click the line              |
| Delete the selected path point or look key                            | `Delete` or `Backspace`            |
| Deselect a path point                                                 | `Escape`                           |
| Swap **Move** and **Aim** in [Camera view](./viewport.md#camera-view) | hold `Shift` while dragging        |
| Cancel a drag in Camera view or on a path                             | `Escape`                           |

## Panes

| Action                                              | Keys     |
| --------------------------------------------------- | -------- |
| Close a docked or merged pane, with its tab focused | `Delete` |

## Outline, details and sequencer lists

| Action                                                   | Input                                     |
| -------------------------------------------------------- | ----------------------------------------- |
| Expand / collapse a folder                               | Click its row                             |
| Expand / collapse a row and everything under it          | `Shift` + click its chevron or folder row |
| Expand / collapse every nested group (details)           | `Shift` + click a group's title           |
| Add an object to the selection, or take it out (outline) | `Ctrl`/`Cmd` + click                      |
| Select every object in between (outline)                 | `Shift` + click                           |
| Select the objects in a folder (outline)                 | `Ctrl`/`Cmd` + click the folder           |
| Clear a filter, then leave the field                     | `Escape`                                  |

## Details pane

| Action                          | Input                                              |
| ------------------------------- | -------------------------------------------------- |
| Scrub a number                  | Drag on it (numbers with a range act as a slider)  |
| Slow scrub (open-ended numbers) | `Alt`/`Option` + drag                              |
| Type a value                    | Click; `Enter` or `Tab` keeps it, `Escape` cancels |

## Keyframe curve popover

| Action           | Keys       |
| ---------------- | ---------- |
| Navigate presets | Arrow keys |
| Cancel           | `Escape`   |
| Apply            | `Enter`    |

## Color picker

| Action       | Keys       |
| ------------ | ---------- |
| Move pointer | Arrow keys |
