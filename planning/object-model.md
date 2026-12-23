# Shared objects, objects made in Studio, and sub sequences

Plan for three Claude Backlog tickets, explored 2026-12-23 against `main` at
111d48f0. **Built so far:** steps 0a, 0b (with the Anime.js work), 1 (shared
objects, see [`shared-objects.md`](../docs/guide/manual/shared-objects.md)), 2
(its Three.js side, see
[`threejs.md`](../docs/guide/extensions/threejs.md#the-same-object-in-several-scenes)),
3 and 4 (animation clips, see
[`animation-clips.md`](../docs/guide/manual/animation-clips.md)), 5 and 6
(objects made in Studio, see
[`created-objects.md`](../docs/guide/manual/created-objects.md)). I tested the
risky parts with a throwaway prototype; those results are marked **Tested**.

## Short answers

**1. Shared objects across sheets: ship.** An object can declare that it is
shared. Its static values are then saved once and every sheet that has the
object uses them. A sheet can still override single props. Animation stays with
each sheet; ticket 3 is how you reuse animation. The change to core is small
because it adds one more layer to the value lookup that already exists.

**2. New instances from the Studio UI: ship a smaller version, last.** Code
registers a factory, Studio gets a "New" menu, and the project state records
what was made. Load order is not the problem the ticket expected: created
objects can exist as soon as the factory is registered, with or without Studio.
The real limit is that your code doesn't know about an object made in Studio.
That suits self-contained things (a light, a prop, a sticker). A look-at point
does nothing until some code looks at it.

**3. Sub sequences: ship a smaller version.** Ship **animation clips**: place
one object's animation on another object's timeline, as often as you like, with
trim, speed, loop, and "add to current values". That covers both uses in the
ticket, the reusable camera move and the reused text animation. Leave out clips
that control a **whole sheet** for now. They need new rules for who owns the
child's playhead, and a few lines of code already do the simple case.

**One mechanism for all three? No.** Ticket 1 changes where a static value comes
from, ticket 3 changes what time a track is read at, and ticket 2 creates
objects. Forcing them together would make each one worse. Two things are shared:

- Ticket 1's extra value layer also gives you half of "Template sheet that you
  can override from another sheet".
- Tickets 1 and 3 divide the work cleanly: **shared objects reuse values, clips
  reuse animation.**

## Decisions

Ash accepted all eight recommendations on 2026-12-23.

| #   | Question                                             | Decided                                                                                                      |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | What does a shared object share?                     | Static values only. Animation is reused with clips.                                                          |
| 2   | You edit a shared prop in one scene. What changes?   | Every scene, unless that prop is overridden in this scene. "Override on this sheet" is a separate action.    |
| 3   | Declare sharing in code or link objects in Studio?   | Code first. Linking in Studio can come later on the same saved data.                                         |
| 4   | Do position, rotation and scale count as shared?     | Yes, with a `local` list for props that belong to the scene, such as `['transform.position']`.               |
| 5   | Which kind of sub sequence comes first?              | Clips on an object. Whole-sheet clips wait until a project needs them.                                       |
| 6   | A prop has its own keyframes and a clip. Which wins? | The clip, while it is playing. Its own keyframes apply the rest of the time.                                 |
| 7   | Build factories now?                                 | Yes, but after 1 and 3, and with built-in ones for Three.js so they are useful without writing code.         |
| 8   | Change how sheet instances work?                     | No. Document them as "everything shared, own playhead". Shared objects and clips cover the cases in between. |

## What exists today

| Feature                                                  | Static values                       | Animation                                        | Playhead          |
| -------------------------------------------------------- | ----------------------------------- | ------------------------------------------------ | ----------------- |
| Two sheets                                               | separate                            | separate                                         | separate          |
| Two instances of one sheet: `project.sheet('Card', 'a')` | the same                            | the same                                         | separate          |
| Variants of one sheet                                    | default, plus overrides per variant | default, plus overrides per variant              | one per variant   |
| GSAP clip                                                | –                                   | lives in GSAP; Backstage stores start and length | follows the sheet |

- **Instances have no per-instance differences.** State is saved per sheet id
  and object key, never per instance. If two scenes should be identical, use
  instances and none of this is needed.
- **Variants are the pattern to copy.** A variant already means "use the default
  unless overridden here", for both values and tracks. Shared objects do the
  same between sheets.
- **Nothing reuses animation between objects** apart from copying and pasting
  keyframes, which then drift apart.
- **`showPropsOf` can't help.** It only accepts objects from the same sheet
  instance.

---

## 1. Shared objects: ship

### How you use it

```ts
const sceneA = project.sheet('Scene A')
const sceneB = project.sheet('Scene B')

sceneA.object('Car', carProps, {shared: true}) // shared under its own key, "Car"
sceneB.object('Props / Car', carProps, {shared: 'Car'}) // other key, same shared object

// Three.js: share the look, keep each scene's placement
autoAddObject(carInB, sceneB, {
  objectKey: 'Car',
  shared: {key: 'Car', local: ['transform.position']},
})
```

In Studio, a shared object has a badge in the outline ("Shared: Scene A, Scene
B"). Each prop is either shared or overridden on this sheet, and its context
menu has:

- **Override on this sheet**
- **Use shared value** (removes the override)
- **Use this value on every sheet**

The object's menu has the last two for all its props at once. That is also how
you convert existing objects. If Scene A and Scene B already have saved values,
those become overrides, so nothing on the site moves when you add `shared`. You
then pick which sheet's values win, in one undoable step.

### How it is saved

Shared values go in a reserved sheet, so the saved format doesn't change:

```json
"sheetsById": {
  "$shared": {"staticOverrides": {"byObject": {"Car": {"material": {"color": "…"}}}}},
  "Scene B": {"staticOverrides": {"byObject": {"Props / Car": {"material": {"roughness": 0.2}}}}}
}
```

I chose this over a new top-level field because everything that edits, undoes,
validates and merges sheet values already works on it. **Tested:** two sheets
followed one shared value, one of them overrode a single axis, and the existing
Studio edit and undo functions worked on `$shared` unchanged. `$shared` must be
reserved in `project.sheet()` and hidden from the outline.

Value order, lowest to highest: prop default → `initialValue` → non-undoable
values → **shared** → this sheet → this sheet's variant → keyframes and clips.

### How it interacts

| With                   | Behaviour                                                                                                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static overrides       | Edits go to the shared value unless the prop is `local` or already overridden here. All static writes pass through three functions in `stateEditors.ts`, so the routing belongs in one helper above them. |
| Sequenced props        | Animating a prop on a sheet makes it local to that sheet. The shared value stays for the others.                                                                                                          |
| Variants               | Shared values have no variants. If the object has a variant override, edits go to that variant, as now.                                                                                                   |
| Undo                   | One step, and it covers all scenes.                                                                                                                                                                       |
| Remote version merge   | Works as is: each value is its own unit. The merge dialog should say "Shared: Car" instead of "$shared".                                                                                                  |
| Agent tools            | `describeObject` says which props are shared. `setStatic` reports the other sheets it changed and can target this sheet only.                                                                             |
| Lite                   | Works; it only involves static values.                                                                                                                                                                    |
| Different prop configs | Each object reads the shared values through its own config. Unknown or invalid ones are ignored.                                                                                                          |

### Watch out for

- **Saving drops values that equal the prop default.** Shared value 5, this
  sheet 0, default 0: the 0 is removed on save and the prop jumps to 5.
  **Tested**, and **variants already have this bug today** (see
  [Bugs found](#bugs-found-on-the-way)). `$shared` values should never be
  dropped, because in Three.js the "default" comes from each scene's own object.
  **As built:** an override of a shared prop is never dropped either, even when
  it equals the shared value. "Override on this sheet" starts from that value,
  so dropping it would undo the override on save.
- **One JavaScript object used in two scenes.** If both sheets write to the same
  mesh or material, the last write wins. That is harmless while the values are
  the same, but not once one sheet overrides or animates. Three.js needs a rule:
  only the sheet of the visible scene applies its values. The Three.js registry
  also links each `Object3D` to one sheet object, so selection in the viewport
  needs a link per sheet.
- **Shared materials.** One `Material` on meshes in two sheets **throws today**
  (**tested**). Since it is literally the same material, the helper should share
  it automatically, with no option needed.
- **As built, both:** each sheet has its own link and its own material object.
  Only the sheets of the scene being rendered write
  (`packages/threejs/src/sceneWriters.ts`), which also covers two scenes in one
  frame.

### Leave out

Shared animation, sharing between projects, shared objects based on other shared
objects, and shared values per variant.

---

## 2. New instances from the UI: ship a smaller version

### How you use it

```ts
const stickers = sheet.factory('Sticker', ({key}) => {
  const el = document.createElement('img')
  document.body.append(el)
  sheet
    .object(key, {src: types.image(''), x: 0, y: 0})
    .onValuesChange((v) => applySticker(el, v))
  return () => el.remove() // when deleted, undone, hot reloaded or unloaded
})

stickers.objects // everything made so far, for code that needs to find them
stickers.onChange((objects) => {})
```

In Studio: right-click in the outline > **New** > Sticker, or the plus icon
beside the sheet. You type a name (the next free one is filled in), and the
object appears selected. Created objects also get **Duplicate** and **Delete**.
Objects made in code don't, because Studio can't remove them from your code. The
factory's `shared` option decides what a duplicate is linked to: a fixed key
links it to the same values, `shared: true` gives it shared values of its own.

`packages/threejs` would ship factories for an empty point, a light and a
primitive mesh. Without those, the feature only helps people who write their
own.

### How it is saved

```json
"Scene A": {
  "createdObjects": {"Stickers / Star": {"factory": "Sticker"}},
  "staticOverrides": {"byObject": {"Stickers / Star": {"x": 40}}}
}
```

The list says what should exist. Core compares it with what does exist, then
creates or removes the difference. Undo, redo, a discarded agent preview and
applying a remote version all just change the list. Values and keyframes are
saved like any other object's.

### Is the timing safe?

**Mostly, yes.** The state file is available as soon as `getProject` returns,
before `project.ready`, with or without Studio. **Tested:** a factory created
its saved object synchronously with its saved value, didn't create it again when
Studio became ready, and followed undo, redo and re-registering.

| Problem                                                       | What happens                                                                                                                                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Factory registered late (lazy route, dynamic import)          | Its objects appear when it registers. Until then their values are kept.                                                                                                          |
| Object made in Studio but not published yet                   | It lives in browser storage, so after a reload it appears at `project.ready`, slightly later than published ones. Development only.                                              |
| Slow assets                                                   | `create` must be synchronous. Return a placeholder (an empty `Group`) and load into it.                                                                                          |
| Hot reload                                                    | Registering the same name again removes the old objects and makes new ones. Without the returned cleanup function you get duplicates, so its absence should warn in development. |
| Factory renamed or deleted in code                            | The object is missing on the page. Studio lists it greyed out with "No factory called Sticker" and offers Delete. Nothing is thrown in production.                               |
| Production without Studio                                     | Works, because core creates the objects. The factory code must be in the production bundle, not behind a development check.                                                      |
| Another person's remote version uses a factory you don't have | Same as a missing factory. The data survives the merge.                                                                                                                          |
| Two people create objects, then merge                         | **Needs work.** **Tested:** the merge compares the whole list, so two unrelated additions conflict. It must compare per object.                                                  |
| Code later uses the same key                                  | `sheet.object()` throws if the props differ. Created objects therefore go in a folder named after the factory, and code wins a clash with a warning.                             |
| Sheet instances                                               | The list is saved per sheet, so each instance gets its own copy.                                                                                                                 |
| Delete                                                        | Removes the list entry, values and keyframes in one undo step. Clips that use its animation become missing-source clips.                                                         |

### Why "smaller"

- **Rename waits.** The key is the object's identity in values, tracks, clips
  and shared links. Renaming has to move all of them, so the first version is
  name-at-creation plus Duplicate and Delete.
- **No arguments in the UI.** Anything adjustable should be a prop.
- **No parenting.** The factory decides where its object goes.
- **Look-at points need a camera prop.** `stickers.objects` lets code find them,
  but choosing a target per camera in Studio is a separate feature of the
  Three.js package.

It is last because the outline has no create or delete UI at all today, and
because it adds something new to maintain: state that causes code to run. It can
only run factories you registered.

Agent tools can edit created objects straight away. `createObject` and
`deleteObject` tools can follow. Lite needs core's part too, or objects would be
missing on lite sites.

---

## 3. Sub sequences: ship animation clips

### Two different ideas

|                            | Clip on an object (build)                             | Clip of a whole sheet (wait)                     |
| -------------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| What it does               | Object B plays the animation of object A              | A parent timeline moves another sheet's playhead |
| Good for                   | Camera moves, text reveals, shakes, idle loops        | A master timeline over many scenes               |
| Different target           | Yes, that is the point                                | Only through sheet instances, set up in code     |
| Source must be on the page | No, it is read from state                             | Yes                                              |
| Playback                   | Calculated from the playhead, nothing to keep in sync | Child playhead has two possible owners           |

### How you use it

1. Animate a camera in Scene A, or on a sheet you keep for moves, such as
   `Camera moves`.
2. In Scene B, select the camera and choose **Add animation from… > Camera moves
   / Orbit**. A clip appears on the camera's row at the playhead.
3. Drag to move, drag the ends to change speed, and Alt-drag the ends to trim.
   The clip's popover has loop, and **Replace values** or **Add to current
   values**.
4. Double-click the clip to open the source. Editing it there updates every clip
   that uses it.

**Add to current values** is what makes camera moves reusable. The source might
move from x 10 to 50. In a scene where the camera rests at 1000, the clip should
go from 1000 to 1040, not jump to 10.

No code is needed at runtime. Other uses:

- One reveal animation on every headline: select several objects, add the clip,
  and optionally stagger the starts.
- A small shake or breathing loop added on top of a hand-animated camera.
- One hover or press animation across many buttons.
- The same scroll reveal at several points on a page-mode timeline.
- The same move twice in one timeline, slower the second time.

### How it is saved

Next to the target object's other tracks, as GSAP clips are:

```json
"tracksByObject": {
  "Camera": {
    "trackIdByPropPath": {},
    "trackData": {
      "x7Kd": {
        "type": "SequenceClipTrack",
        "source": {"sheetId": "Camera moves", "objectKey": "Orbit", "variant": "default"},
        "start": 5, "duration": 8,
        "sourceStart": 0, "sourceEnd": 4,
        "cycleDuration": 2,
        "mode": "add"
      }
    }
  }
}
```

Only `source`, `start` and `duration` are required. `cycleDuration` loops the
source and means the same as it does for Anime.js clips on
`worktree-animejs-support`, so one timeline UI can serve both.

### Rules

| Topic                          | Rule                                                                                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Time                           | `start` and `duration` are in the target sequence's units, the trim is in the source's. Speed follows from the two, so a move authored in seconds works on a page-mode timeline measured in percent. |
| Before, between, after         | Before the first clip, hold its first value. After a clip, hold its last value until the next one starts. This is what keyframes do.                                                                 |
| Own keyframes on the same prop | Apply outside the clip. During the clip, `replace` hides them and `add` adds to them.                                                                                                                |
| Overlapping clips              | `replace`: the one that started last wins. `add`: they sum, on top of any `replace` clip.                                                                                                            |
| `add`                          | Numbers only. Colours, strings and booleans are ignored. Rotations add per axis, which is fine for small moves and wrong for large multi-axis ones.                                                  |
| Props                          | Matched by path and read through the target's config. Props the target lacks are skipped.                                                                                                            |
| Nesting                        | A clip reads the source's **keyframes only**, not clips on the source. One level, so a cycle can't happen.                                                                                           |
| Missing source                 | The clip does nothing and shows as broken in Studio.                                                                                                                                                 |
| Deleting or trimming a source  | Studio warns with the number of clips that use it.                                                                                                                                                   |
| Variants                       | A target inherits the default variant's clips until it is overridden in that variant, which copies them along with its keyframes.                                                                    |

**Playback, scrubbing and page mode need no extra work.** A clip is a
calculation from the playhead position, so there is nothing to start, stop or
keep in sync, in any direction or at any rate. **Tested:** one move on cameras
in two scenes with the source sheet never created in code, the same move twice
on one timeline, trim, speed, loop, `add`, a page-mode parent, and own keyframes
outside the clip. The prototype didn't cover variants or overlapping `replace`
clips.

| With                 | Behaviour                                                                                                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static overrides     | `add` builds on the static value. `replace` hides it, so the details panel must show "Driven by clip: Orbit".                                                                                      |
| Undo                 | Normal: adding, moving or trimming is one step.                                                                                                                                                    |
| Remote version merge | **Must be fixed first.** The merge only looks at tracks tied to a prop, so clip changes in the other version are dropped without a word. **Tested**, for the new clips and for today's GSAP clips. |
| Validation           | The dev server rejects unknown track types, so the schema must change in the same release. Older core ignores the clip; the object keeps its static value.                                         |
| Agent tools          | `sampleValues` and `describeObject` must include clips. Add tools to add, change and remove a clip.                                                                                                |
| Lite                 | No sequences in lite, so clips are stripped like other tracks.                                                                                                                                     |

### As built (steps 3 and 4)

Where the table left room, or building it showed something:

- **`add` keeps what it added** after the clip ends, until a `replace` clip
  starts. This is "after a clip, hold its last value" applied to `add`: a move
  from 1000 to 1040 stays at 1040.
- **`add` counts from `sourceStart`**, so a trimmed clip starts with no jump.
- **Left out in the state:** `sourceStart` is 0 and `sourceEnd` is the source's
  last keyframe. Studio always writes both, so adding a keyframe after the end
  of a source doesn't change the speed of clips that already play it.
- **Loops:** whole cycles restart. The end of a clip shows the end of its last
  whole cycle, or wherever a cut-off cycle got to.
- **A new clip runs at the source's speed**, and the sequence grows to fit.
  Between seconds and percent there is no natural speed, so it takes a quarter
  of the sequence.
- **Setting a prop under an `add` clip** saves the value minus what the clip
  adds, so the prop shows what was typed.
- **Dragging an inherited clip in a variant** edits the default variant's clip.
  Adding one there first gives the variant its own copy, and so do the agent
  tools.
- **An object can play its own keyframes** again, later on the same timeline.
- **"Add to"** picks several objects with ticks, in the add dialog or in the
  outline while it is open.
- **A prop that a `replace` clip drives is locked** in Studio: details pane,
  keyframe buttons, menus ("Sequence all" and the like skip it), viewport gizmo
  and asset drops. Writes to it are dropped in the transaction, so nothing is
  left to undo. So own keyframes have to be there before the clip is added.
- **Editing a source while previewing it** happens on the clip: it unfolds, and
  the source's rows show under it, scaled to the clip (`openClip.ts`). This was
  chosen over a second small sequencer for the source: one playhead, no second
  timeline to keep in view, and the keyframes sit at the times they play. The
  source sheet's playhead follows the sequencer's, so its details pane and
  keyframe buttons work at that time. One clip at a time; the marquee and the
  graph editor don't cover unfolded rows.
- **GSAP and Anime.js clips share the drag code** with these (`useClipBarDrag`).
  Alt-drag to trim is for animation clips only.

**Speed**, on the production playground build of `sequencer-stress` (24 objects,
10 props each, playing, panels docked): main-thread time per frame was 0.6 ms at
the median (0.9 ms p95) with keyframes only, 0.5 ms (0.8) with 23 of the objects
playing a clip, and 0.7 ms (1.2) with four overlapping clips on each.

### Whole-sheet clips: why wait

The core change is easy. **Tested:** a sheet's playhead can follow a parent
through two levels with an offset and a different speed. The rules around it are
not:

- **Ownership.** If a parent drives a sheet, what does `child.sequence.play()`
  do? In page mode it warns and does nothing; that would be the rule here too.
- **Editing.** To edit the child you need to scrub it by itself, so Studio needs
  a "solo" state that lets go of the parent.
- **Cycles.** A driving B driving A overflowed the stack in the prototype. It
  must be blocked when adding the clip and again at runtime, because a merge can
  create one.

Until then, this works in code, for the case where a parent simply offsets a
child:

```ts
onChange(master.sequence.pointer.position, (p) => {
  intro.sequence.position = Math.min(Math.max(p - 2, 0), 4)
})
```

If a project needs it in Studio, it can reuse the clip's timing fields and
timeline row.

### Leave out

Clips inside clips, easing on a clip, blending or crossfades, renaming props
between source and target, clips that animate a group of objects at once, and
audio.

---

## The two related tickets

- **"Template sheet that you can override from another sheet"**: gets cheaper.
  The shared layer can point at another sheet instead of `$shared`, so
  `project.sheet('Scene B', {extends: 'Scene A'})` would get values and
  overrides from step 2 below. Inheriting **animation** would still need work,
  following how variants fall back to the default variant's tracks. Build the
  layer to take an address, not a hard-coded `$shared`.
- **"Revisit Sheet Instances"**: I'd close it with a documentation change. No
  guide page says what instances share. Per-instance values would be a third
  override system beside variants and shared objects. For "the same animation
  with different values", use separate objects with a clip.

## Build order

Sizes are rough lines of product code, without tests: S under 150, M 150–500, L
500–1,200.

| Step  | What                                                                                                     | Size | Needs                     |
| ----- | -------------------------------------------------------------------------------------------------------- | ---- | ------------------------- |
| 0a ✓  | Keep an override that equals the prop default when the value underneath differs. Fixes variants now.     | S    | –                         |
| 0b ✓  | Include clip tracks in remote version merges. Fixes GSAP and Anime.js clips now.                         | S–M  | Anime.js branch merged    |
| 1 ✓   | `shared` in core, edit routing, outline badge, prop menu, converting existing objects, agent tools, docs | M    | 0a                        |
| 2     | Three.js: `shared` option, automatic shared materials across sheets, one object in several scenes        | M    | 1, Three.js branch merged |
| 3 ✓   | Clips in core, schema, merge, sampling. Usable by hand-written state in tests only.                      | M    | 0b                        |
| 4 ✓   | Clips in Studio: add, move, stretch, trim, loop, mode, broken and driven states, agent tools, docs       | L    | 3                         |
| 5 ✓   | Factories in core with per-object merging                                                                | M    | –                         |
| 6 ✓   | Factories in Studio: New, Duplicate, Delete, missing state. Three.js built-in factories, docs            | M    | 5                         |
| Later | Link objects in Studio, template sheets, whole-sheet clips, renaming created objects                     |      |                           |

Ship after step 2, after step 4 and after step 6. Each is useful alone.

**Bundle size.** The prototype of the shared layer, clips and the whole-sheet
playhead together added 0.6 KB gzipped to full core (45.5 → 46.1 KB, my own
esbuild production bundle). Factories weren't in it. Expect about 1 KB for
everything. Lite gets only the shared layer and factories.

## Risks

1. **Changing something in every scene without noticing.** The biggest usability
   risk of sharing. The badge has to be visible while editing, not only in the
   outline.
2. **Three places a static value can come from** (shared, sheet, variant), plus
   clips. The details panel must always say which one you are looking at, or
   this gets confusing fast.
3. **Clashes with the open branches.** Step 4 changes the same timeline files as
   `worktree-animejs-support`, and step 2 the same files as
   `worktree-threejs-improvements`. Merge those first.
4. **Clip cost.** A clip reads the source's tracks every frame. The prototype
   copied the object's values per frame, which is too slow for many clips. The
   real version should use the cached readers that keyframes use, and be
   measured on the `sequencer-stress` demo.
5. **Source edits reach far.** That is the feature, but a source used by six
   scenes needs its usage shown in the editor.

## Bugs found on the way

Found on `main` at 111d48f0. 1 and 3 are fixed (steps 0a and 0b), 2 isn't.

1. **Variant values equal to the prop default are lost.** Default variant 5,
   mobile 0, prop default 0: saving removes mobile's 0, so mobile shows 5 after
   publishing. It also happens while editing: with mobile at 3, setting it to 0
   in Studio shows 5 (`equalsDefault` in `createTransactionPrivateApi.ts`).
   **Both tested.**
2. **One Three.js material on meshes in two sheets throws** "only accepts
   objects from the same sheet instance". **Tested.** From reading it,
   `worktree-threejs-improvements` still has this.
3. **GSAP clip changes are dropped by remote version merges.** Moving a clip in
   a remote version shows up as no change at all. **Tested.** The Anime.js plan
   already lists it as a known gap.
