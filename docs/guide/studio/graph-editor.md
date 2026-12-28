---
title: Graph editor
order: 6
---

# Graph editor

The graph editor draws animated props as curves, with time across and value up.
Use it to see how fast something moves, and to shape several keyframes by eye.
It sits below the timeline in the [sequencer](./sequencer.md) and zooms and
scrolls with it.

<Shot name="graph-editor" alt="The graph editor under the timeline, with the curves of two props and their handles" />

## Show a prop

Click the dot on a prop's row in the sequencer. The graph editor opens with that
prop's curve. Click more dots to compare props, from the same object or others.
Click a dot again to take its curve away.

Each curve takes a colour, shown on its dot and in the list beside the graph.
There are six, after which they repeat.

In the list:

- Point at a row, or `Tab` to it, to fade the other curves.
- Click the **×** on a row to remove its curve.
- Click the **×** beside **Graph Editor** to close it. The **Graph editor**
  button above the timeline opens it again, once a prop has its dot on.

The scale at the side belongs to the first number curve in the list. Each curve
is stretched to fill the height, so two curves at the same height don't have the
same value.

## Which props can be shown

Any animated prop with its own row. A group such as position has no dot: open it
and pick `x`, `y` or `z`.

| Prop                              | What the graph shows                       | What you can drag    |
| --------------------------------- | ------------------------------------------ | -------------------- |
| Number                            | Its value over time                        | Time, value, handles |
| Colour, text, on/off and the rest | How far each change has got, not the value | Time, handles        |

For the second kind, each keyframe has a dot at the bottom and one at the top:
the start and end of a change. There is no curve between two keyframes with the
same value.

## Move keyframes and handles

- **Drag a keyframe** to change when it happens and, for a number, its value.
- **Click a keyframe** to type its value.
- **Drag a handle** to shape the curve. Point at a curve, or select a keyframe
  at one of its ends, to see its handles. A handle stays between its two
  keyframes in time, and can go as high or low as you like.
- **`Alt`/`Option` + drag a number keyframe** to keep the speed at the keyframes
  on either side. Hold the key before you start dragging.

Springs, bounces and holds have no handles. Change them in the
[easing popover](./easing.md), from the line between the keyframes on the
timeline.

A dashed line after the last keyframe shows that the value stays there.

## Delete

Right-click a keyframe or one of its handles → **Delete** to remove the
keyframe. Right-click a curve → **Delete** to remove the keyframes at both its
ends.
