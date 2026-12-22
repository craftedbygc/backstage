# Working with sequences

> **Not in Backstage Lite:** Sequences, keyframes, and the Sequence Editor are full-Backstage features. Lite uses static props and [sheet variants](../backstage-lite/variants.md) only. See [Choosing lite or full](../backstage-lite/choosing-lite-or-full.md).

Each sheet has one **sequence**—the timeline of sequenced props.

## Sequencing props

1. Select an object.
2. In the Details Panel, right-click a prop → **Sequence**.
3. Keyframes appear in the Sequence Editor (dope sheet).

For compound props, right-click the group → **Sequence all**.

Use **Make static** to remove a prop from the timeline (deletes its keyframes).

## Frame rate

The sequencer snaps the playhead and keyframes to a grid, and labels positions as seconds and frames (for example `01s12f`). The grid is the sequence's **frames per second**, stored as `subUnitsPerUnit` in the sheet's state. New sequences use **60**.

To change it, click the `fps` value next to the playhead time in the sequencer bar and enter a whole number from 1 to 1000. It is undoable and saved with the sheet like the sequence length.

It only sets the grid. Keyframe positions are stored in seconds, so changing the frame rate never moves a keyframe. Sequences saved without a value use 60, and ones that store a value keep it. Page-mode sheets have a fixed grid, and the control is hidden there ([Sheet modes](./sheet-modes.md)).

## Custom tween labels

Right-click a **connector bar** between keyframes in the Sequence Editor → **Name** to assign a custom tween name. Labels persist in project state, show on the bar (ellipsis + hover tooltip), and can be cleared from the same menu.

## Keyframes

- Click the diamond on a track to add a keyframe at the playhead.
- Right-click a keyframe → **Delete**.
- Click a keyframe to edit values in the inline editor.

## Aggregate keyframes

Compound props get aggregate keyframes when child keyframes share the same time—drag them to move the group.

## Focus range

Drag with `Shift` + left mouse in the sequencer header to define a focus range for editing. See [Keyboard shortcuts](./keyboard-shortcuts.md).

## Playback from code

```ts
sheet.sequence.play()
sheet.sequence.pause()
sheet.sequence.position = 2.5
```

Attach audio with `sheet.sequence.attachAudio()` ([Audio](./audio.md)).

## API

[Sequence API](/api/backstage-core#sequence)
