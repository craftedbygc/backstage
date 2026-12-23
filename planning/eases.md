# Springs, bounces and custom ease presets

**Status:** built and merged into `main`, all of the plan Ash approved on
2026-12-23. Use and presets: [Easing](../docs/guide/manual/sequences.md#easing).

## Decisions

- A keyframe has an optional `ease` holding a spring's or bounce's settings. It
  wins over the handles, and `type: 'hold'` wins over it. One field, so a merge
  or paste can't separate a spring from its settings. The handles are kept, so
  switching back to Curve restores them.
- A spring or bounce **stretches to fill the gap** between its keyframes: it
  lands on the keyframe and works in page mode, where there are no seconds. So a
  spring has one control, bounciness: once stretched, stiffness, damping, mass
  and duration all do the same job.
- A keyframe **copies** a preset and doesn't remember its name, so editing or
  deleting one breaks nothing and production needs no definitions.
- Project presets are saved in the `settings` block of `backstage.config.json`.
  Without a dev server Studio shows the line to paste and keeps nothing: a
  browser-only copy would look like the team had it.
- "Elastic" is a preset of the spring (0.72), not a third type. It is up to 11%
  of the distance away from the classic `elastic.out`.
- Agents' "bounce" and "elastic" use these eases, not extra keyframes.

## Rules for related work

- Types and playback: `backstage/shared/src/sequence/keyframeEase.ts`, used by
  core and Studio. Built-in and project presets: `studio/src/easing/`. The
  popover: `CurveEditorPopover/EasingEditor.tsx`.
- `bounce` means the same as in Anime.js. The spring ends slightly short of 1
  (0.7% at most), and core spreads the error so it lands exactly.
- `{count: 3, height: 0.25}` is exactly the classic bounce-out (GSAP
  `bounce.out`).
- Anything that copies or compares keyframes must include `ease`: the paste
  paths copy fields by hand, and merge descriptions and the dope sheet's
  re-render check compare them. Setting any other easing must clear it.
- The agent tool descriptions have two copies (Studio's `ai/toolDefinitions.ts`
  and the dev server's `aiToolDefinitions.ts`).
- The dev server merges presets by name, so two people saving at once keep both.
  Each preset is written on one line. `PUT /settings` has a 4 KB limit, so send
  only what changed.
- In code and config, a name in both lists takes the code's value. Deployed
  sites have no dev server, so they only get presets passed in code.
- Clip easing (GSAP, Anime.js) is curves only, with no overshoot: a clip's time
  can't run backwards.

## Known gaps

- Springs, and Back, overshoot past a prop's `range`: core clamps keyframe
  values, not the values between them. The docs say so. Clamping would change
  existing Back animations, so it's a separate decision.
- Adding a keyframe inside a spring splits it into a complete spring and a
  default curve, as with curves and holds.

## Deferred

- In and In Out springs and bounces: could be an optional direction setting.
- Starting velocity, to carry on from the previous tween: an optional setting.
- A third `ease` type of sampled points, for pasting a CSS `linear()` curve
  (`animationLibraries/cssEasing.ts` can read one).
- "Update the tweens that use this preset" (match by value).

## Left out

- Stiffness, damping and mass, and importing them: they reduce to bounciness.
- Changing the gap from the selector to give a spring a chosen duration: it
  would have to move a keyframe.
- Folders and reordering for presets, and presets for whole keyframe sequences.
- `steps()` and freehand curves with more than two handles.
- Springs that react to input at runtime: those belong in code.
