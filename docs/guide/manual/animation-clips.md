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

A clip can also move an object along a line in space. See
[Camera paths](./camera-paths.md).

## Add a clip

1. Animate the source.
2. Right-click the object that should play it, in the outline or in the
   sequencer, and choose **Add animation from…**
3. Pick the source. The list has every object with keyframes on props this one
   has too.
4. Choose **Replace values** or **Add to values** ([below](#replace-or-add)).
5. To give more objects on the sheet the same animation, tick them in the
   outline or under **Also add to**. **Stagger** starts each clip a little after
   the one before.

The clip starts at the playhead, at the source's own speed. The sequence grows
if the clip doesn't fit.

## Edit the keyframes of a clip

Double-click a clip on the timeline, or click its arrow in the list. The
source's keyframes unfold under it, at the times the clip plays them. Edit them
there while you scrub and play the page: every object that plays them changes as
you go. The shaded part is what the clip plays, and on a looping clip the
keyframes are in the cycle under the playhead.

Click one of the unfolded props to edit the source in the Details Panel, at the
time the playhead is at.

To get there from the source, click its **2 clips** label in the Details Panel
or the sequencer and pick a clip.

One clip unfolds at a time. Double-click it again to fold it. If the source is
on the same sheet as the clip, its keyframes are on the timeline already, so
double-clicking selects it. If it isn't on the page, there is nothing to unfold.

Selecting several keyframes by dragging a box covers the sheet's own keyframes,
not the unfolded ones, and those can't show in the graph editor. For both, use
**Open source** to go to the source's own timeline.

## Edit a clip

On the timeline:

| Do                           | To                                                                       |
| ---------------------------- | ------------------------------------------------------------------------ |
| Drag the clip                | Move it                                                                  |
| Drag an end                  | Play it faster or slower. On a looping clip, add or remove cycles        |
| `Alt`/`Option` + drag an end | Trim it, at the same speed                                               |
| Double-click                 | Edit its keyframes in place                                              |
| Right-click                  | **Edit clip**, **Edit keyframes here**, **Open source**, **Remove clip** |

A trimmed clip has a striped outline where the rest of the source would play.

**Edit clip** has everything else: the exact start and length, the part of the
source to play (**Play from** and **Play to**), replace or add, and **Loop**
with its cycle length. You can also open it from **Clips** in the Details Panel.

Start and length are in the units of the sheet the clip is on, and the trim is
in the source's. So a move made in seconds also works on a
[page-mode](./sheet-modes.md) sheet, where a clip is measured in percent of the
scroll.

## Replace or add

**Replace values** sets each prop to the source's value.

**Add to values** adds how far the source has moved since the clip's start. If
the source goes from 10 to 50, an object at 1000 goes to 1040. Use it for moves
that should start from wherever the object is, and for a shake or a drift on top
of another animation. It works on numbers only; colours, strings and booleans
are left alone. Rotations add per axis, which suits small moves.

When there is more than one thing on a prop:

- **Its own keyframes** play outside the clips. During a clip, **Replace** hides
  them and **Add** adds to them.
- **Before the first clip and after a clip**, a prop without keyframes of its
  own holds the clip's first or last value, as it does around keyframes. What an
  **Add** clip added stays too, until a **Replace** clip starts.
- **Overlapping clips:** the **Replace** clip that started last wins, and every
  **Add** clip adds to it.

Props the object doesn't have, or has with another type, are skipped.

## See what drives a prop

In the Details Panel, a prop that a clip sets has a dashed outline and can't be
changed or sequenced there. Hover it to see which clip: "Driven by clip: Moves /
Orbit". To change it, right-click it and choose **Open source**. A prop that a
clip adds to can still be changed.

To give a prop its own keyframes outside a **Replace** clip, sequence it before
you add the clip. After that, you can edit them while the playhead is outside
the clip.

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
- **[Instances of one sheet](./sheets.md#sheet-instances)** reuse everything,
  and only the playhead is their own.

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
