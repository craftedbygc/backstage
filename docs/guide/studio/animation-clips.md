---
title: Animation clips
order: 7
---

# Animation clips

An animation clip plays one object's keyframes on another object. Animate a
camera move once and use it in every scene, or give ten headlines the same
entrance. The clips follow their source: change a keyframe there and every
object that plays it changes.

::: info

**Not in Backstage Lite:** Clips play keyframes, and Lite has none.

:::

<Demo name="animation-clips" panes="sequencer" />

Clips are made in Studio and saved with the project, so there is nothing to
write in code. The object that plays a clip only needs props with the same names
as the source. The source can be any object with keyframes: on the same sheet,
on another one, or on a sheet you keep for moves. That sheet doesn't have to be
on the page for the clips to play.

A clip can also move an object along a line in space. See
[Camera paths](./camera-paths.md). And it can play everything on another sheet:
see [Whole sheets](#whole-sheets).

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
6. Click **Add clip**.

The clip starts at the playhead, at the source's own speed. The sequence grows
if the clip doesn't fit.

## Edit the keyframes of a clip

Double-click a clip on the timeline, or click its arrow in the list. The
source's keyframes unfold under it, at the times the clip plays them. Edit them
there while you scrub and play the page: every object that plays them changes as
you go. The shaded part is what the clip plays, and on a looping clip the
keyframes are in the cycle under the playhead.

Click one of the unfolded props to edit the source in the Details pane, at the
time the playhead is at.

To get there from the source, click its **2 clips** label in the Details pane or
the sequencer and pick a clip.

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
| `Alt`/`Option` + drag an end | Trim it, at the same speed. Not on looping or path clips                 |
| Double-click                 | Edit its keyframes in place                                              |
| Right-click                  | **Edit clip**, **Edit keyframes here**, **Open source**, **Remove clip** |

A trimmed clip has a striped outline where the rest of the source would play.

**Edit clip** has everything else: the exact **Start** and **Length**, the part
of the source to play (**Play from** and **Play to**), replace or add, and
**Loop** with its **Cycle length**. You can also open it from **Clips** in the
Details pane.

Start and length are in the units of the sheet the clip is on, and the trim is
in the source's. So a move made in seconds also works on a
[page-mode](../build/scroll.md#page-mode) sheet, where a clip is measured in
percent of the scroll.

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

## Whole sheets

A sheet's timeline can play another sheet's. Say several pages share a
background that has a sheet of its own: add that sheet to each page's timeline,
and the background plays its part whenever the page does.

<DemoLink name="shared-background">Three pages play the same background, each a
different part of it.</DemoLink>

1. Open the timeline of the sheet that should play the other one.
2. Put the playhead where the other sheet should start.
3. Click **+** next to **Filter objects**, or right-click the sheet in the
   outline and choose **Add sheet to sequence…**
4. Pick the sheet and click **Add clip**.

The clip is under **Sheets** at the top of the timeline. Move, stretch, trim,
loop and remove it [like any clip](#edit-a-clip), or click **−** on its row to
remove it. It can't be unfolded: double-click it to open the other sheet's own
timeline.

- **In a gap and after the clip**, the other sheet stays where the clip left it.
  Before the first clip, the timeline leaves it alone.
- **Whichever moved last leads.** Open the other sheet and scrub it to work on
  it by itself. The clip leads again as soon as you play or scrub the sheet it
  is on. The same goes for two sheets that play the same one.
- **Variants:** the other sheet shows the variant it is set to. The clip only
  sets the time.
- **Sheet instances:** the clip plays the instance with the same name as the one
  it is on. If there is none, it plays the default one.
- **Loops:** a sheet can't play itself, directly or through other sheets. The
  list says which ones it can't play and why.

To play or stop the other sheet from code as well, see
[Sheets played by another sheet](../build/playback.md#sheets-played-by-another-sheet).

## See what drives a prop

In the Details pane, a prop that a clip sets has a dashed outline and can't be
changed or sequenced there. Hover it to see which clip: "Driven by clip: Moves /
Orbit". To change it, right-click it and choose **Open source**. A prop that a
clip adds to can still be changed.

To give a prop its own keyframes outside a **Replace** clip, sequence it before
you add the clip. After that, you can edit them while the playhead is outside
the clip.

A source shows how many clips play it, such as **2 clips**, in the Details pane
and in the sequencer. Studio warns you when you delete or shorten a source that
clips use, and names the objects. Undo brings it back.

If a source is gone, its clips do nothing and show as broken on the timeline.
They play again when the source is back.

## Variants

An object that isn't overridden in a [sequence variant](../build/variants.md)
plays the default variant's clips. Adding a clip while another variant is shown
gives that variant its own version of the object, with a copy of the clips and
keyframes it had.

## Limits

- A clip finds its source by the names of the object and its sheet. If a
  developer renames either in code, the clip breaks.
- A clip plays the source's keyframes, not the clips on the source. To combine
  moves, put several clips on the object.
- A clip has no easing of its own. Ease the source.
- A sheet played by a clip has to be on the page. The clip starts to play it as
  soon as it is.
- A clip of a whole sheet has no **Add to values**.

## Clips, shared objects or sheet instances?

- **Clips** reuse animation: one object's, or a whole sheet's.
- **[Shared objects](../build/shared-objects.md)** reuse static values.
- **[Instances of one sheet](../build/sheets.md#sheet-instances)** reuse
  everything, and only the playhead is their own.
