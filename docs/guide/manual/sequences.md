# Working with sequences

> **Not in Backstage Lite:** Sequences, keyframes, and the Sequence Editor are
> full-Backstage features. Lite uses static props and
> [sheet variants](../backstage-lite/variants.md) only. See
> [Choosing lite or full](../backstage-lite/choosing-lite-or-full.md).

Each sheet has one **sequence**—the timeline of sequenced props.

## Sequencing props

1. Select an object.
2. In the Details pane, hover the prop's mark and click the diamond (or
   right-click the prop → **Sequence**).
3. The prop gets a row in the sequencer, with a first keyframe at the playhead.

For compound props, right-click the group → **Sequence all**.

Use **Make static** (or **Make all static**) to take a prop off the timeline.
This deletes its keyframes.

## Frame rate

The sequencer snaps the playhead and keyframes to a grid, and labels positions
as seconds and frames (for example `01s12f`). The grid is the sequence's
**frames per second**, stored as `subUnitsPerUnit` in the sheet's state. New
sequences use **60**.

To change it, click the `fps` value next to the playhead time in the sequencer
bar and enter a whole number from 1 to 1000. It is undoable and saved with the
sheet like the sequence length.

It only sets the grid. Keyframe positions are stored in seconds, so changing the
frame rate never moves a keyframe. Sequences saved without a value use 60, and
ones that store a value keep it. Page-mode sheets have a fixed grid, and the
control is hidden there ([Sheet modes](./sheet-modes.md)).

## Custom tween labels

Right-click the line between two keyframes in the sequencer → **Name tween**.
Labels persist in project state, show on the bar (ellipsis + hover tooltip), and
**Edit tween name** / **Clear tween name** in the same menu change them.

## Keyframes

- Move the playhead, change the value in the Details pane, and a keyframe is
  added there. Or click a sequenced prop's mark to add or remove a keyframe at
  the playhead.
- Click a keyframe to edit its value; drag it to move it (it snaps to other
  keyframes).
- Click the line between two keyframes to pick its [easing](#easing).
- `Shift` + drag selects several keyframes, across objects; `Delete` removes
  them. Right-click for **Copy** / **Delete**, and right-click empty track space
  for **Paste Keyframes**.
- `Shift` + `←` / `→` jumps between keyframes. While the sequencer is filtered,
  only between those on the rows it shows.
- `Alt`/`Option` + `←` / `→` moves the selected keyframes by a frame, with
  `Shift` by ten.
- For value-over-time editing, click a prop row's coloured dot to open it in the
  **graph editor**.

## Easing

Click the line between two keyframes to open the easing popover. Pick a preset,
or pick a type and adjust it:

- **Curve:** drag the two handles, or type `0.2, 0.9, 0.3, 1.1` or
  `cubic-bezier(…)`. Drag a handle past the top or bottom to overshoot, as the
  **Back** presets do.
- **Spring:** swings past the next keyframe and settles on it. **Bounciness**
  sets how much. Type `spring(0.5)` to set it by hand.
- **Bounce:** falls onto the next keyframe and rebounds. **Bounces** is how
  often, **Height** how far. Type `bounce(3, 0.25)` to set both.
- **Hold:** stays put, then jumps at the next keyframe.

A spring or bounce always takes the whole time between its two keyframes, so to
slow one down, move the right-hand keyframe. The copy button gives you a curve
as CSS, or a spring as the matching [Anime.js](https://animejs.com)
`spring({bounce, duration})`.

A curve, spring or bounce that overshoots also goes past a prop's `range`: an
`opacity` that springs from 0 to 1 is above 1 for a moment.

With several tweens selected, the change applies to all of them.

### Your own presets

Press **+** next to the easing's settings to save it as a preset. It appears
under **Project** at the top of the popover, for everyone on the project.
Right-click it there to rename it, replace it with the current ease or delete
it.

Studio saves presets in `backstage.config.json` through the
[dev server](./dev-server.md#_1-map-projects-to-files). Without one, it shows a
line to paste into that file or into your code:

```ts
studio.initialize({
  easePresets: {
    'Soft land': [0.2, 0.9, 0.3, 1.1],
    'Card pop': {type: 'spring', bounce: 0.4},
  },
})
```

A tween gets a copy of the preset's easing. Changing or deleting a preset later
doesn't change your animations.

## Aggregate keyframes

Compound props get aggregate keyframes when child keyframes share the same
time—drag them to move the group.

## Reusing an animation

An [animation clip](./animation-clips.md) plays one object's keyframes on
another object, on any sheet. Right-click the object that should play it → **Add
animation from…**.

## Focus range

`Shift` + drag in the sequencer's ruler to create a focus range. While it's
enabled, playback and jump to start/end stay inside it. Right-click it to
disable or delete it. See [Keyboard shortcuts](./keyboard-shortcuts.md).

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

Read the keyframes on a prop, for example to drive something outside Backstage
from the same timing:

```ts
const keyframes = sheet.sequence.getKeyframes(obj.props.x)
// [{id, position, value, handles, connectedRight, type?, …}]
```

## API

[Sequence API](/api/backstage-core.isequence)
