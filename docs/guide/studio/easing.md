---
title: Easing
order: 5
---

# Easing

Easing is how a value gets from one keyframe to the next: gently, sharply, with
a spring or in one jump. Click the line between two keyframes in the
[sequencer](./sequencer.md) to change it.

<Shot name="easing" alt="The easing popover, with its search field, preset curves and the curve being edited" />

## Pick a preset

Point at a preset to preview it on your page, and click to apply it. To search,
type part of a name, such as `expo` or `back`, in the field at the top. The
arrow keys move through the results, `Enter` keeps the change and `Escape`
undoes it.

## Shape your own

Below the presets, pick a type.

| Type       | What it does                                    | Settings                                    |
| ---------- | ----------------------------------------------- | ------------------------------------------- |
| **Curve**  | Speeds up and slows down as you draw it         | The two handles of the curve                |
| **Spring** | Swings past the next keyframe and settles on it | **Bounciness**: how much                    |
| **Bounce** | Falls onto the next keyframe and rebounds       | **Bounces**: how often. **Height**: how far |
| **Hold**   | Stays put, then jumps at the next keyframe      | None                                        |

Drag a handle past the top or bottom of the curve to overshoot, as the **Back**
presets do. Drag the bottom edge of the curve view to give it more room.

You can also type an ease in the field: `0.2, 0.9, 0.3, 1.1` or
`cubic-bezier(…)` for a curve, `spring(0.5)` or `bounce(3, 0.25)`.

A spring or bounce always takes the whole time between its two keyframes. To
slow it down, move the right-hand keyframe.

A curve, spring or bounce that overshoots can also go past a prop's limits: an
`opacity` that springs from 0 to 1 is above 1 for a moment.

## Change several at once

`Shift` + drag to select the keyframes, then click the line between two of them.
The change applies to every selected pair. When they differ, the field says
**Multiple easings selected** until you choose one.

## Copy an ease

- **To another tween:** the field is selected when the popover opens. Copy its
  text, open the other tween and paste it in.
- **With its keyframes:** [copy and paste](./sequencer.md#copy-and-paste) keeps
  the easing.
- **Out of Studio:** the copy button gives a curve as CSS, or a spring as
  [Anime.js](https://animejs.com) code.

## Your own presets

Press **+** (**Save as preset**) beside the ease's settings and name it. It
appears under **Project** at the top of the popover, for everyone on the
project. Right-click it there to rename it, replace it with the current ease or
delete it.

Studio saves presets in the project's [config file](../reference/config-file.md)
through the [dev server](../ship/dev-server.md#_1-map-projects-to-files).
Without one, it gives you a line to pass to your developer. Presets that are set
in code can't be changed here.

A tween gets a copy of the preset. Changing or deleting a preset later doesn't
change your animations.
