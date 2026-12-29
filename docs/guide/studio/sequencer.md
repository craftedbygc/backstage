---
title: Sequencer
order: 4
---

# Sequencer

The sequencer is the timeline at the bottom of Studio. Use it to make things
move: set a value at one time and another value later, and the page animates
between them. Each sheet has its own timeline, called its **sequence**. To start
it from code, see [Playback](../build/playback.md).

::: info

**Not in Backstage Lite:** Lite has no sequences or keyframes. See
[Choosing lite or full](../lite/index.md#choosing-lite-or-full).

:::

<Demo name="sequencing" panes="sequencer" />

## Animate a prop

1. Select an object.
2. In the Details pane, point at the mark left of a prop and click the diamond.
   Or right-click the prop → **Sequence**.
3. The prop gets an empty row in the sequencer. Change its value: that adds a
   keyframe at the playhead.
4. Move the playhead and change the value again. That adds a second keyframe.

To animate every prop in a group at once, right-click the group → **Sequence
all**. **Make static** (or **Make all static**) takes a prop off the timeline
again and deletes its keyframes.

## Keyframes

| To                       | Do this                                                               |
| ------------------------ | --------------------------------------------------------------------- |
| Add one                  | Move the playhead and change the value, or click the diamond          |
| Remove one               | Put the playhead on it and click the diamond, or right-click it       |
| Edit its value           | Click it                                                              |
| Move it                  | Drag it                                                               |
| Move two neighbours      | Drag the line between them                                            |
| Go to the next one       | The arrows on the prop's row, or `Shift` + `←` / `→`                  |
| Change how it gets there | Click the line between two keyframes to set the [easing](./easing.md) |

The diamond is in the Details pane and on the prop's row in the sequencer.

## Select several

`Shift` + drag a box over keyframes. It can cross rows and objects, and the view
scrolls when you reach an edge.

- Drag any selected keyframe to move them all.
- `Alt`/`Option` + `←` / `→` moves them one frame, with `Shift` ten.
- `Delete` or `Backspace` removes them.
- Click the line between two selected keyframes to give every selected pair the
  same [easing](./easing.md).

`Shift` + click empty space to clear the selection.

## Copy and paste

1. Right-click a keyframe, or the line between two, and choose **Copy**. With
   several selected, it says **Copy (selection)**.
2. Move the playhead to where the copy should start.
3. Right-click empty space on a row and choose **Paste Keyframes**.

The keyframes keep their spacing and easing. You can paste onto another prop or
object. On the row of an object or group, they go to the props with the same
names. Pasting only fills props that are already animated.

## Group and object rows

The row of an object, a group of props or a folder shows a bar from its first
keyframe to its last. Drag the bar to move all of them. Drag one end to stretch
or squeeze them in time.

## Play

The buttons above the timeline jump to the start, step back a frame, play, step
forward, jump to the end and turn **loop** on or off. `Space` plays and pauses.
Loop is on until you turn it off.

To scrub, drag the playhead, or click or drag empty space on the timeline. Click
the playhead's head to type a time.

On a [page-mode](../build/scroll.md#page-mode) sheet the scroll drives the
playhead, so play and loop are off. The timeline runs from 0% to 100% of the
scroll, and moving the playhead scrolls the page.

### Focus range

To work on one part, `Shift` + drag in the ruler. Drag the range or its ends to
adjust it. Play it from inside and playback stays inside; jump to start and end
stop at its ends. Right-click it to **Disable focus range** or **Delete focus
range**.

## Sequence length

A new sequence is 10 seconds long. To change that, drag the handle at its end on
the ruler, or click the handle and type a **Length**. Keyframes past the end are
kept and greyed out. A page-mode sheet is always 100%.

## Other sheets

The **+** next to **Filter objects** adds another sheet's sequence to this one,
such as a background that several pages share. See
[Whole sheets](./animation-clips.md#whole-sheets).

## Markers

Markers label moments on the timeline.

- **Place:** right-click the playhead → **Place marker**.
- **Label:** click the marker and type.
- **Move:** drag it.
- **Remove:** right-click it → **Remove marker**.

Markers are your own notes. Studio keeps them in your browser and doesn't save
them with the project.

## Find your way around

| To                     | Do this                                                     |
| ---------------------- | ----------------------------------------------------------- |
| Zoom                   | The zoom slider, `Ctrl` + scroll, or pinch                  |
| Scroll sideways        | `Shift` + scroll, or drag with the middle mouse button      |
| Show some objects only | Type in **Filter objects** (the outline has its own filter) |
| Widen the names column | Drag its right edge                                         |
| Open a folder or group | Click its row. `Shift` + click does everything under it     |
| See a prop in Details  | Click its row                                               |
| Select an object       | Click its row                                               |

**Sequencer scroll wheel** in [Settings](./settings-and-layout.md#settings)
makes the plain wheel zoom.

Dragging snaps to frames. To line something up exactly, drag it onto a keyframe,
a marker or the playhead, and it snaps to that.

## Frame rate

Times read as seconds and frames: `01s12f` is one second and 12 frames. A new
sequence has 60 frames per second. To change it, click the `fps` value beside
the time and enter a whole number from 1 to 1000. It only changes what things
snap to, so no keyframe moves. Page-mode sheets don't have this setting.

## Name a tween

The stretch between two keyframes is a tween. Right-click its line → **Name
tween** to label it on the timeline. **Edit tween name** and **Clear tween
name** are in the same menu.

## GSAP and Anime.js rows

Animations your developer registered from [GSAP](../integrations/gsap.md) or
[Anime.js](../integrations/animejs.md) appear as bars instead of keyframes. Add
one with **Add to sequence at playhead** on its object, then drag the bar to
move it, or an end to change its length. Right-click it for **Edit easing** or
**Remove from sequence**. Scroll triggers on a page-mode sheet are shown for
reference and can't be edited.

## Close the sequencer

Click **×** at the top right of the sequencer. **Sequencer** in the toolbar, or
`Alt`/`Option` + `2`, brings it back.

## Next

- [Easing](./easing.md): curves, springs and bounces.
- [Graph editor](./graph-editor.md): see and shape values over time.
- [Animation clips](./animation-clips.md): play one object's animation on
  another.
- [All keys and mouse actions](./shortcuts.md).
