# Working with sequences

> **Not in Backstage Lite:** Sequences, keyframes, and the Sequence Editor are full-Backstage features. Lite uses static props and [sheet variants](../backstage-lite/variants.md) only. See [Choosing lite or full](../backstage-lite/choosing-lite-or-full.md).

Each sheet has one **sequence**—the timeline of sequenced props.

## Sequencing props

1. Select an object.
2. In the Details pane, hover the prop's mark and click the diamond (or right-click the prop → **Sequence**).
3. The prop gets a row in the sequencer, with a first keyframe at the playhead.

For compound props, right-click the group → **Sequence all**.

Use **Make static** (or **Make all static**) to take a prop off the timeline. This deletes its keyframes.

## Custom tween labels

Right-click the line between two keyframes in the sequencer → **Name tween**. Labels persist in project state, show on the bar (ellipsis + hover tooltip), and **Edit tween name** / **Clear tween name** in the same menu change them.

## Keyframes

- Move the playhead, change the value in the Details pane, and a keyframe is added there. Or click a sequenced prop's mark to add or remove a keyframe at the playhead.
- Click a keyframe to edit its value; drag it to move it (it snaps to other keyframes).
- Click the line between two keyframes to pick an easing preset or shape the curve.
- `Shift` + drag selects several keyframes, across objects; `Delete` removes them. Right-click for **Copy** / **Delete**, and right-click empty track space for **Paste Keyframes**.
- `Shift` + `←` / `→` jumps between keyframes.
- For value-over-time editing, click a prop row's coloured dot to open it in the **graph editor**.

## Aggregate keyframes

Compound props get aggregate keyframes when child keyframes share the same time—drag them to move the group.

## Focus range

`Shift` + drag in the sequencer's ruler to create a focus range. While it's enabled, playback and jump to start/end stay inside it. Right-click it to disable or delete it. See [Keyboard shortcuts](./keyboard-shortcuts.md).

## Playback from code

```ts
sheet.sequence.play()
sheet.sequence.pause()
sheet.sequence.position = 2.5
```

`play()` takes options and returns a promise that resolves when playback stops:

```ts
await sheet.sequence.play({
  iterationCount: Infinity, // loop
  range: [1, 3], // play only this part
  rate: 0.5,
  direction: 'alternate', // or 'normal', 'reverse', 'alternateReverse'
})
```

Read the keyframes on a prop, for example to drive something outside Backstage from the same timing:

```ts
const keyframes = sheet.sequence.getKeyframes(obj.props.x)
// [{id, position, value, handles, connectedRight, type?, …}]
```

Attach audio with `sheet.sequence.attachAudio()` ([Audio](./audio.md)).

## API

[Sequence API](/api/backstage-core#sequence)
