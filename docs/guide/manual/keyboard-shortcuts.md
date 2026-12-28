# Keyboard & mouse controls

`Mod` is `Cmd` on macOS and `Ctrl` elsewhere. Studio's tooltips show each
shortcut the way your platform writes it.

## Studio-wide

Undo, redo and hide / show Studio work wherever focus is, except in a text
field. The others work when focus is inside Studio or on nothing in particular
(the page body), so a focused control on your own page keeps its keys.

| Action                                                            | Keys                                                                   |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Undo                                                              | `Mod` + `Z`                                                            |
| Redo                                                              | `Mod` + `Shift` + `Z` (also `Ctrl` + `Y` on Windows and Linux)         |
| Hide / show Studio                                                | `Alt`/`Option` + `\`                                                   |
| Filter the pane under the pointer (outline, details or sequencer) | `/`                                                                    |
| Show / hide the outline                                           | `Alt`/`Option` + `1`                                                   |
| Show / hide the sequencer                                         | `Alt`/`Option` + `2`                                                   |
| Show / hide the details pane                                      | `Alt`/`Option` + `3`                                                   |
| Show / hide the versions pane                                     | `Alt`/`Option` + `4` (with [remote versions](./remote-versions.md) on) |

## Sequencer

| Action                            | Keys                                 |
| --------------------------------- | ------------------------------------ |
| Play / pause                      | `Space`                              |
| Previous / next frame             | `←` / `→`                            |
| Previous / next keyframe          | `Shift` + `←` / `→`                  |
| Jump to start / end               | `Home` / `End`                       |
| Move selected keyframes 1 frame   | `Alt`/`Option` + `←` / `→`           |
| Move selected keyframes 10 frames | `Alt`/`Option` + `Shift` + `←` / `→` |
| Delete selected keyframes         | `Delete` or `Backspace`              |

While the sequencer is [filtered](./studio.md), `Shift` + `←` / `→` and the
previous / next keyframe buttons only visit keyframes on the rows the filter
shows, collapsed ones included.

Moving keyframes works like dragging them: a track's keys stop together at the
start and end of the sequence, and replace any key they land on. Each press is
one undo step.

Frame and keyframe stepping act on the selected sheet's sequence. In
[page mode](./sheet-modes.md) the arrows belong to the page's own scrolling.

To keep `Space` for your own page, call
`studio.disablePlayPauseKeyboardShortcut()` (and
`enablePlayPauseKeyboardShortcut()` to restore it).

## Dope sheet

| Action                                                      | Input                                                                                                                                                                  |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Select keyframes (across objects)                           | `Shift` + drag; the view scrolls when you reach an edge                                                                                                                |
| Clear the selection                                         | `Shift` + click empty space                                                                                                                                            |
| Trim an [animation clip](./animation-clips.md)              | `Alt`/`Option` + drag its end                                                                                                                                          |
| Wait at a point of a [path](./camera-paths.md)              | `Alt`/`Option` + drag its dot                                                                                                                                          |
| Cancel copying values                                       | `Escape`                                                                                                                                                               |
| Context menu                                                | Right click                                                                                                                                                            |
| Place marker at playhead                                    | Right click the playhead                                                                                                                                               |
| Create focus range                                          | `Shift` + drag in the sequencer header                                                                                                                                 |
| Zoom                                                        | `Ctrl`/`Control` + scroll (or pinch), or the transport's zoom slider. **Sequencer scroll wheel** in the [settings](./studio.md#settings) can make the plain wheel zoom |
| Pan horizontally                                            | `Shift` + scroll                                                                                                                                                       |
| Pan                                                         | Drag empty dope sheet space                                                                                                                                            |
| Keep handle speeds while dragging a keyframe (graph editor) | `Alt`/`Option` + drag                                                                                                                                                  |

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

| Action                          | Input                                             |
| ------------------------------- | ------------------------------------------------- |
| Scrub a number                  | Drag on it (numbers with a range act as a slider) |
| Slow scrub (open-ended numbers) | `Alt`/`Option` + drag                             |
| Type a value                    | Click; `Enter` commits, `Escape` cancels          |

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
