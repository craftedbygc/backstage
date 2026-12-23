# Shared objects, objects made in Studio, and animation clips

**Status:** built and merged into `main`: every step (0a to 6) of the plan made
on 2026-12-23.

How they behave and how they're saved:
[`shared-objects.md`](../docs/guide/manual/shared-objects.md),
[`created-objects.md`](../docs/guide/manual/created-objects.md),
[`animation-clips.md`](../docs/guide/manual/animation-clips.md) and
[`threejs.md`](../docs/guide/extensions/threejs.md#the-same-object-in-several-scenes).

They are three separate mechanisms on purpose: sharing changes where a static
value comes from, clips change what time a track is read at, and factories
create objects. **Shared objects reuse values, clips reuse animation.**

## Decisions (agreed by Ash, 2026-12-23)

1. Shared objects share static values only. Animation is reused with clips.
2. Editing a shared prop changes it in every scene, unless it's overridden on
   this sheet. Overriding is a separate action.
3. Sharing is declared in code. Linking objects in Studio can come later, on the
   same saved data.
4. Transforms are shared too, with a `local` list for props that belong to the
   scene.
5. Clips on an object first. Whole-sheet clips wait until a project needs them.
6. While a clip is playing it wins over the object's own keyframes on that prop.
7. Factories come with built-in Three.js ones, so they're useful without writing
   code.
8. Sheet instances stay as they are ("everything shared, own playhead"). Shared
   objects and clips cover the cases in between.

## Rules for related work

- Value order, lowest first: prop default, `initialValue`, non-undoable values,
  shared, sheet, sheet variant, then keyframes and clips.
- Shared values live in a reserved `$shared` sheet rather than a new top-level
  field, so edit, undo, validation and merge already work on them.
- Never drop `$shared` values on save for equalling the default: in Three.js the
  "default" comes from each scene's own object. Nor an override of a shared
  prop, even one equal to the shared value, or saving would undo the override.
- Three.js: each sheet has its own link and material object, and only the sheets
  of the scene being rendered write (`packages/threejs/src/sceneWriters.ts`),
  because one JavaScript object used in two scenes takes the last write.
- Anything new that is saved (a track type, a list on a sheet) must also go in
  the state schema, or the dev server rejects it, and in the remote version
  merge, per item, or changes are lost or unrelated additions conflict.
- A clip is only a calculation from the playhead, with nothing to start or keep
  in sync. It reads the source's keyframes, not its clips, so there are no
  cycles.
- Lite has the shared layer and factories, and no clips.

## As built, where it isn't in the guide

- `sourceStart` defaults to 0 and `sourceEnd` to the source's last keyframe.
  Studio always writes both, so adding a keyframe after the end of a source
  doesn't change the speed of clips that already play it.
- `add` counts from `sourceStart`, so a trimmed clip starts with no jump.
- Loops restart whole cycles. The end of a clip shows the end of its last whole
  cycle, or wherever a cut-off cycle got to.
- A new clip between seconds and percent has no natural speed, so it takes a
  quarter of the sequence.
- Setting a prop under an `add` clip saves the value minus what the clip adds.
- Dragging an inherited clip in a variant edits the default variant's clip.
  Adding one there first gives the variant its own copy (also for agent tools).
- Writes to a prop that a `replace` clip drives are dropped in the transaction,
  so nothing is left to undo.
- Editing a source happens on the clip, which unfolds (`openClip.ts`). This beat
  a second small sequencer: one playhead, and keyframes sit where they play.
- GSAP, Anime.js and animation clips share their drag code (`useClipBarDrag`).
- Clips cost no more than keyframes in the `sequencer-stress` demo.

## Known gap

- `studio-lite`, or `mode: 'lite'` on full core: a prop driven only by a clip
  can be given a static value that doesn't show.

## Not built, could come later

- Whole-sheet clips (a parent timeline moving another sheet's playhead). The
  core change is easy; the rules aren't: what `child.sequence.play()` does, a
  "solo" state for editing the child, and blocking cycles both when adding and
  at runtime (a merge can create one; A driving B driving A overflows the
  stack). A code `onChange` on the parent's position does the simple case. If
  built, reuse the clip's timing fields and timeline row.
- Linking objects in Studio.
- Template sheets (`project.sheet('B', {extends: 'A'})`): point the shared layer
  at another sheet instead of `$shared`. Animation would still need inheriting,
  the way variants fall back to the default's tracks.
- Renaming an object made in Studio: the key is its identity in values, tracks,
  clips and shared links, so all of them would have to move.
- `createObject` and `deleteObject` agent tools.

## Left out

- Shared animation: clips are how animation is reused.
- Sharing between projects, shared objects based on other shared objects, and
  shared values per variant: no need yet.
- Per-instance values on sheet instances: a third override system beside
  variants and shared objects.
- Factory arguments in the UI: anything adjustable should be a prop. Parenting
  of made objects: the factory decides where its object goes.
- A camera picking a look-at point in Studio: a separate Three.js feature.
- Clips inside clips, easing on a clip (ease the source), blending or
  crossfades, renaming props between source and target, clips that animate a
  group at once, and audio.
