# Animation clips

> **Not in Backstage Lite:** Clips play keyframes, and Lite has none.

An animation clip plays one object's keyframes on another object. Animate a
camera move once and use it in every scene, or give ten headlines the same
entrance. The clips follow their source: change a keyframe there and every
object that plays it changes.

Clips are made in Studio and saved in the state file, so there is nothing to
write in code. The objects only need props with the same names:

```ts
const moves = project.sheet('Moves')
const sceneA = project.sheet('Scene A')
const sceneB = project.sheet('Scene B')

// Animated in Studio. Nothing on the page has to use it.
moves.object('Orbit', {angle: 0, height: 0, distance: 10})

// Both play it with a clip
sceneA.object('Camera', {angle: 0, height: 0, distance: 10, zoom: 1})
sceneB.object('Camera', {angle: 0, height: 0, distance: 10})
```

The source can be any object with keyframes: on the same sheet, on another one,
or on a sheet you keep for moves. Production reads the source from the state
file, so its sheet doesn't have to exist on the page.

## Add a clip

1. Animate the source.
2. Right-click the object that should play it, in the outline or in the
   sequencer, and choose **Add animation from…**
3. Pick the source. The list has every object with keyframes on props this one
   has too.
4. Choose **Replace values** or **Add to values** ([below](#replace-or-add)).
5. To give more objects on the sheet the same animation, tick them under **Also
   add to**. **Stagger** starts each clip a little after the one before.

The clip starts at the playhead, at the source's own speed. The sequence grows
if the clip doesn't fit.

## Edit a clip

On the timeline:

| Do | To |
| --- | --- |
| Drag the clip | Move it |
| Drag an end | Play it faster or slower. On a looping clip, add or remove cycles |
| `Alt`/`Option` + drag an end | Trim it, at the same speed |
| Double-click | Open the source |
| Right-click | **Edit clip**, **Open source**, **Remove clip** |

**Edit clip** has everything else: the exact start and length, the part of the
source to play (**Play from** and **Play to**), replace or add, and **Loop** with
its cycle length. You can also open it from **Clips** in the Details Panel.

Start and length are in the units of the sheet the clip is on, and the trim is in
the source's. So a move made in seconds also works on a
[page-mode](./sheet-modes.md) sheet, where a clip is measured in percent of the
scroll.

## Replace or add

**Replace values** sets each prop to the source's value.

**Add to values** adds how far the source has moved since the clip's start. If
the source goes from 10 to 50, an object at 1000 goes to 1040. Use it for moves
that should start from wherever the object is, and for a shake or a drift on top
of another animation. It works on numbers only; colours, strings and booleans are
left alone. Rotations add per axis, which suits small moves.

When there is more than one thing on a prop:

- **Its own keyframes** play outside the clips. During a clip, **Replace** hides
  them and **Add** adds to them.
- **Before the first clip and after a clip**, a prop without keyframes of its own
  holds the clip's first or last value, as it does around keyframes. What an
  **Add** clip added stays too, until a **Replace** clip starts.
- **Overlapping clips:** the **Replace** clip that started last wins, and every
  **Add** clip adds to it.

Props the object doesn't have, or has with another type, are skipped.

## See what drives a prop

In the Details Panel, a prop that a clip sets has a dashed outline. Hover it to
see which clip: "Driven by clip: Moves / Orbit".

A source shows how many clips play it, such as **2 clips**, in the Details Panel
and in the sequencer. Studio warns you when you delete or shorten a source that
clips use, and names the objects. Undo brings it back.

If a source is gone, its clips do nothing and show as broken on the timeline.
They play again when the source is back.

## Variants

An object that isn't overridden in a [sequence variant](./sheet-variants.md)
plays the default variant's clips. Adding a clip while another variant is shown
gives that variant its own version of the object, with a copy of the clips and
keyframes it had.

## Limits

- A clip plays the source's keyframes, not the clips on the source. To combine
  moves, put several clips on the object.
- A clip has no easing of its own. Ease the source.
- A clip plays one object, not a whole sheet.

## Clips, shared objects or sheet instances?

- **Clips** reuse animation.
- **[Shared objects](./shared-objects.md)** reuse static values.
- **[Instances of one sheet](./sheets.md#sheet-instances)** reuse everything, and
  only the playhead is their own.

## State file

A clip is a track of the object that plays it:

```json
"tracksByObject": {
  "Camera": {
    "trackIdByPropPath": {},
    "trackData": {
      "x7Kd": {
        "type": "SequenceClipTrack",
        "source": {"sheetId": "Moves", "objectKey": "Orbit"},
        "start": 5, "duration": 8,
        "sourceStart": 0, "sourceEnd": 4,
        "cycleDuration": 2,
        "mode": "add"
      }
    }
  }
}
```

Object keys and sheet ids are how a clip finds its source, so renaming either in
code breaks it.
