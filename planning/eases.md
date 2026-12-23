# Springs, bounces and custom ease presets

Plan for two backlog tickets (2026-12-23). Nothing is built yet.

- **Overshoot + springs ease support**: "like bounce or back. look at anime.js
  springs for reference"
- **Custom ease presets** (v1 release): "allow declaring custom presets in code so
  they appear in the ease selector. allow creating in the ease selector and saving
  as a custom preset. needs to be available in the project for everyone so perhaps
  could be saved via the dev server to backstage.config.json or the ease code shown
  and prompted to save there manually if the dev server isnt on"

They are planned together because a saved preset can hold a spring, and both
change the ease selector.

## Recommendation

1. **Add an optional `ease` to a keyframe**, holding a spring's or a bounce's
   settings: `"ease": {"type": "spring", "bounce": 0.5}`. Curves and holds are
   saved as they are now. Core works the ease out from the settings, which adds
   about 270 bytes gzipped.
2. **A spring always fills the gap between its two keyframes**, so it has one
   control, bounciness. Stiffness, damping, mass and duration would all do the same
   job here (see [Springs](#springs)).
3. **A preset is a named ease that is copied onto the keyframe.** The keyframe
   doesn't remember the name, so editing or deleting a preset never changes an
   animation, and production needs nothing extra.
4. **Presets are saved in the `settings` block of `backstage.config.json`**, which
   the dev server can already write to. Code can add more with
   `studio.initialize({easePresets})`.
5. **Build the data, core, agent tools and preset storage now.** Build the
   selector UI after the Anime.js branch lands, because that branch splits the
   selector into the component we'd be editing.

"Back" already works. The selector has Back In, Out and In Out, and dragging a
handle above 1 or below 0 sets the amount.

## Decisions for Ash

| # | Question | Recommended | Otherwise |
| --- | --- | --- | --- |
| 1 | Does a spring stretch to fit the gap, or run for its own length? | **Stretch.** It behaves like every other ease, always lands on the keyframe, and works in page mode, where there are no seconds. | Its own length: it sits still at the end of a long gap, and jumps at the end of a short one. |
| 2 | Does a keyframe copy a preset or stay linked to it? | **Copy.** Later we can add "update the tweens that use this", which finds them by matching values. | Linked: editing a preset changes every tween using it, but the definitions must ship to production, and a deleted or renamed preset breaks animations. |
| 3 | What happens to a new preset when there's no dev server? | **Show the line to paste, with a Copy button.** The preset isn't kept anywhere until it's pasted. | Also keep it in this browser: it shows up straight away, but it's easy to think the team has it. |
| 4 | Is "elastic" its own ease? | **No, a preset of the spring** (bounciness 0.72). It isn't identical to the classic curve: up to 11% of the distance apart. | A third type, for an exact match with GSAP's `elastic.out`. |
| 5 | Do springs and bounces need In and In Out versions? | **Not now.** They can be added later as an optional setting, which versions from before then would play as Out. | Add them now, with a direction control and more presets. |
| 6 | Should agents' "bounce" and "elastic" use the new eases? | **Yes.** Today they add 5 or 6 extra keyframes, which are awkward to edit afterwards. | Keep adding keyframes. |

Decisions 1 and 2 are the ones that are hard to change after v1.

## How it works today

- A tween's curve is one cubic bezier, split across two keyframes: the left one's
  `handles[2..3]` and the right one's `handles[0..1]`. The left keyframe's `type`
  is `bezier` or `hold`.
- One function evaluates it: `getEasing` in
  `backstage/shared/src/sequence/readKeyframedTrack.ts`. Core and the agents'
  `sampleValues` both use it.
- A bezier can overshoot once at each end. It can't cross the target repeatedly or
  hit it and rebound, so **springs, elastic and bounce can't be saved** as a tween.
- The selector's presets are a fixed list of bezier strings (`EASING_PRESETS` in
  `CurveEditorPopover/shared.ts`). The agent tools build their names from the same
  list.
- There is no copy and paste for an ease alone, only for keyframes.
- `PUT /settings` on the dev server changes the `settings` block of
  `backstage.config.json` and leaves the other values alone. It accepts only
  settings listed in `protocol.ts`, and at most 4 KB.

## Data format

```ts
type Keyframe = {
  // …as now
  /** The tween to the right. Wins over the handles; `type: 'hold'` wins over it. */
  ease?: KeyframeEase
}

type KeyframeEase =
  | {type: 'spring'; bounce: number} // 0 to 0.95
  | {type: 'bounce'; count: number; height: number} // 1 to 8, above 0 and below 1
```

In `state.json`, still one line per keyframe:

```json
{"id":"lYjaxYA49k","position":0,"connectedRight":true,"handles":[0.5,1,0.5,0],"type":"bezier","value":0,"ease":{"type":"spring","bounce":0.5}},
{"id":"q8ZtW1c0Pd","position":1.4,"connectedRight":true,"handles":[0.5,1,0.5,0],"type":"bezier","value":240}
```

Rules to settle before v1:

- **`type` stays `bezier` and the handles are left alone.** They are what an older
  runtime plays, and what comes back when you switch from Spring to Curve.
- **Core ignores an `ease` type it doesn't know** and plays the handles. New types
  can then be added after v1 without breaking older sites.
- `definitionVersion` stays `0.4.0`, so nothing needs migrating.

### Options compared

| | **`ease` with settings** | New value for `type` | Sampled points, like CSS `linear()` | Several beziers |
| --- | --- | --- | --- | --- |
| Core size | ~270 bytes gzipped | the same | less | none if they are real keyframes |
| `state.json` | ~40 characters, readable | the same | ~280 characters for 40 points, unreadable | 5 or 6 extra keyframes |
| Accuracy | exact | exact | 40 points are up to 5% off on bouncy curves | close |
| Editing later | change one number | change one number | only if the settings are saved too | move every keyframe |
| Older core | plays the handles | **plays a hold, so the value jumps** | depends on where it's saved | plays it correctly |
| Older dev server | saves, with a warning | **refuses to save the file** | depends on where it's saved | saves |
| Remote merge | part of its keyframe | part of its keyframe | part of its keyframe | can be merged half-and-half |
| Copy, undo | one field | one field, but the settings still need a home | one field | many keyframes |

The older-version behaviour rules out a new `type`. Sampled points could come later
as a third `ease` type, for pasting a CSS `linear()` curve.

## Springs

Reference: Anime.js 5.1.0's source, run side by side with a sketch of our version.

Anime.js takes either `bounce` and `duration`, or `stiffness`, `damping`, `mass` and
`velocity`. It works out how long the spring takes to settle and makes that the
animation's duration. We can't: the keyframes set the duration.

Once a spring is stretched to a fixed length, its speed cancels out. What's left is
how much it oscillates, plus any starting velocity. So:

```
damping   = 1 - bounce
frequency = 7 × √(1 / damping² − 1)
x(t)      = 1 − e^(−7t) × (cos(frequency × t) + 7 × sin(frequency × t) / frequency)
```

- `bounce` means the same as in Anime.js. With the timing matched, the two curves
  are within 0.1% of each other, and 0.7% at `bounce: 0`.
- At `t = 1` the spring is about 0.1% short of the target (0.7% at `bounce: 0`).
  Core spreads that error over the tween, so it lands exactly.
- At `bounce: 0` the frequency is 0, so `sin(…) / frequency` becomes `t`.

**What the fixed gap means in use.** More bounciness fits more swings into the same
time, so the value also arrives sooner:

| Bounciness | Overshoot | First reaches the target |
| --- | --- | --- |
| 0.25 | 3% | 39% of the way through |
| 0.5 | 16% | 17% |
| 0.75 | 44% | 7% |
| 0.9 | 73% | 2% |

To slow a bouncy spring down, move the right keyframe. The slider stops at 0.9,
since beyond that it's a buzz.

The selector shows the matching Anime.js settings, such as
`spring({bounce: 0.5, duration: 628})` for a 1.4 s gap, to copy into code or compare
with a developer's values. The duration is `gap × 0.9 × (1 − bounce)`. It is read
only: editing it would have to move a keyframe.

## Bounce

The value falls to the target and rebounds `count` times. The first rebound reaches
`height` of the distance, and each later one the same fraction of the one before.
`{count: 3, height: 0.25}` matches the classic bounce-out (GSAP's `bounce.out`)
exactly.

## Presets

```ts
type Ease = [x1: number, y1: number, x2: number, y2: number] | KeyframeEase
```

The same shape is used in code, in the config file and by the agents. The Anime.js
branch also saves a clip's ease as `[x1, y1, x2, y2]`.

**In code**, for Studio only:

```ts
studio.initialize({
  easePresets: {
    'Soft land': [0.2, 0.9, 0.3, 1.1],
    'Card pop': {type: 'spring', bounce: 0.4},
  },
})
```

**In `backstage.config.json`**:

```json
{
  "projects": {"Homepage": "src/backstage/homepage.json"},
  "settings": {
    "easePresets": {
      "Soft land": [0.2, 0.9, 0.3, 1.1],
      "Card pop": {"type": "spring", "bounce": 0.4}
    }
  }
}
```

- The two lists are combined. If a name is in both, the one in code wins, as with
  other settings.
- Names are up to 40 characters, and can't repeat a built-in name (ignoring case).
- One bad entry is skipped and reported in `settingsError`; the others still load.
- **Deployed sites** have no dev server, so Studio there can't read the config file.
  The docs should show passing it in:
  `studio.initialize({easePresets: config.settings.easePresets})`.

### Saving from the selector

1. Press **Save as preset**, type a name, press Enter.
2. With a dev server, Studio sends `PUT /settings` with only that preset. The server
   merges presets by name, so two people saving at once keep both. A new name is
   refused if it's already taken.
3. Without one, or if the server is too old, has no config file or fails to save,
   a dialog shows the line to paste:
   `"Card pop": {"type": "spring", "bounce": 0.4}`. The same line is valid in both
   the config file and code, and the dialog says where each goes. It also says that
   the config file is read only through a dev server.

Right-click a project preset to **Rename**, **Replace with current ease** or
**Delete**. Presets from code can't be changed there, and say so. These write to a
file, so they aren't part of undo; Delete asks first.

### Dev server changes

- Add `easePresets` to `protocol.ts`, its copy in
  `backstage/shared/src/devServerProtocol.ts`, and the validation.
- Merge by name in `patchConfigSettings`; `null` deletes one preset.
- Write each preset on one line. The current writer uses `JSON.stringify` with
  indentation, which would put every bezier on six lines.
- The 4 KB limit stays, as each request carries only the presets that change.

## Selector UI

It follows `planning/studio-ui-refresh.md`: existing primitives and tokens, CSS
modules, new parts in the gallery first. The boards have no design for springs, so
this extends the Easing popover's own layout.

```
Easing                      0.00 → 1.40s
[ Search or paste an ease            ]
 Project
 [Soft land] [Card pop]
 Built-in
 [Quad Out] [Quad In Out] …
 … [Spring] [Soft spring] [Elastic] [Bounce]
[ Curve | Spring | Bounce ]        [ + ]
┌──────────────────────────────────────┐
│            curve preview             │
└──────────────────────────────────────┘
 Bounciness  ───●───── 0.50
 spring({bounce: 0.5, duration: 628})  ⧉
```

- **Curve / Spring / Bounce** is a `SegmentedControl`. Curve keeps its two handles.
  Spring has Bounciness; Bounce has Bounces and Height.
- **+** is **Save as preset**. It turns the row into a name field.
- The preview and the preset icons draw a sampled line for springs and bounces.
- **Search** also accepts `spring(0.5)` and `bounce(3, 0.25)`. Text is read as an
  ease first and as a search if that fails, because both start with a letter.
- Hover preview, Escape, Enter, arrow keys and several selected tweens work as now.
  "Several different easings" must compare `ease` too.
- **Clip easing** (GSAP and Anime.js) shows only Curve and hides springs, bounces and
  presets that overshoot: a clip's time can't run backwards.
- **Graph editor:** draws the real curve, hides the bezier handles on that segment,
  and makes room for the overshoot.

## What to reuse from the Anime.js branch

From `.claude/worktrees/animejs-support`, uncommitted when this was written:

- `EasingEditor.tsx`: the popover's content without its keyframe code, already
  shared with clip easing. Our work goes here. `applyEasing` and `easing` change from
  bezier handles to `Ease`; `presets` and `clampValues` stay.
- `CurveSegmentEditor` takes easings instead of keyframes, so it can draw ours.
- `labelOfEasing` (`shared.ts`) and `describeBezier` (`ai/easing.ts`) name an ease.
  Both need to know project presets.
- Its fixes to previewing and Escape in the popover.
- `animationLibraries/cssEasing.ts` can read a CSS `linear()`, if we ever support
  pasting one. Nothing else in `animationLibraries/` is needed.

Section 5b of its `planning/animejs.md` suggests a new keyframe type for springs.
This plan uses a new field instead, because of what older versions do with an
unknown type.

## Build steps

Sizes: S is under about 150 changed lines, M 150 to 400, L 400 to 800, with tests.

### Before the Anime.js branch lands

1. **Format and playback (M).** The type, `backstage/shared/src/sequence/eases.ts`
   (used by core and Studio), `getEasing`, the state schema and its validation.
   - The validator rejects bad settings on a known `ease` type, but only warns about
     an unknown one, so an older server doesn't block a newer Studio.
   - `setKeyframeType` clears `ease`, so the current selector still works on a
     spring. A new `setKeyframeEase` sets it.
   - All three paste paths copy `handles` and `type` by hand, so `ease` has to be
     added to them and to `setKeyframeAtPosition`.
2. **Everything that reads an ease (M).** The graph editor (curve, handles, extents,
   and Alt-drag, which must leave springs alone), `keyframeShape` in
   `remoteVersions/merge/describe.ts`, which otherwise calls an ease-only change
   unchanged, and the current selector's preview. The dope sheet skips re-rendering
   when only handles change (`keyframesEqualForDopeSheetChrome`); add `ease` there so
   an open selector can't show an old one.
3. **Agent tools (S).** `spring`, `elastic`, `bounce` and settings objects in
   `setEasing` and `animateProp`; reading them back; removing the code that expands
   them into keyframes. Setting any other easing must clear `ease`. The tool
   descriptions have two copies.
4. **Preset storage and API (M).** The dev server changes, `easePresets` in
   `studio.initialize`, one Studio list that combines them, and preset names in the
   agent tools. After this step presets from code and the config file work for
   agents, and show in the current selector if they are beziers.

Steps 1 to 4 can ship without the new UI. The Anime.js branch changes seven of the
same files (`stateEditors.ts`, `stateSchema.ts`, `validateState.ts`, `describe.ts`,
`ai/editTools.ts` and both tool descriptions), plus
`ai/easing.ts`. Most of its changes are in other places; the `setEasing` description is
the exception. Expect small conflicts. In step 2, keep changes to the selector's own
files to the minimum, as that branch rewrites them.

### After it lands

5. **Springs and bounces in the selector (L).** The type switch, controls, sampled
   drawing, built-in presets, typed input, gallery entries.
6. **Presets in the selector (M).** The Project group, Save as preset, the paste
   dialog, rename, replace and delete.
7. **Docs (S).** `sequences.md`, `studio.md`, `dev-server.md`, the agent docs,
   changelog, and a spring in the Sequencing demo.

Step 6 needs 4 and 5. For v1, step 1 matters most, since it fixes the format; the
presets ticket needs 4, 5 and 6.

## Risks

- **Overshoot goes past a prop's `range`.** Core clamps keyframe values, not the
  values between them, so opacity can reach 1.16 and a colour can leave 0 to 1. Back
  already does this, but springs make it common. The docs should say so. Clamping
  would change existing Back animations, so it's a separate decision.
- **Adding a keyframe inside a spring splits it.** The first half becomes a complete
  spring and the second a default curve, as happens with curves and holds today.
- **An older Studio can't edit a spring.** It shows and changes the handles, but
  `ease` still wins in a newer core. This only affects teams on mixed versions.
- **Preset names in the grid.** Tiles are about 58 px wide, so long names are cut
  short, with the full name in the tooltip.
- **The keyboard grid assumes one flat list.** Two groups need a change to
  `useUIOptionGrid`, or arrow keys will jump columns at the group boundary.

## Leave out

- Stiffness, damping and mass, and importing them. They reduce to bounciness here.
- Starting velocity. It would let a spring carry on from the previous tween's speed;
  it can be added later as an optional setting.
- Changing the gap from the selector to give a spring a chosen duration.
- "Update the tweens that use this preset", folders and reordering for presets.
- Presets for whole keyframe sequences.
- CSS `linear()`, `steps()` and freehand curves with more than two handles.
- Springs that react to input at runtime. Those belong in code, not on a timeline.
