# Camera paths

**Status:** built on 2026-12-23. How to use it is in the
[guide](../docs/guide/studio/camera-paths.md); this is how it works and why.
Based on a teammate's prototype, the
[Camera path editor](https://claude.ai/artifact/Y2X4eM9i5MZX3aMSNx6VZS).

A path separates **shape** (where the camera goes), **timing** (when it gets
there) and **look** (what it faces). In keyframes those are baked together, so
changing one breaks the others.

## Decisions

Ash agreed to all of these.

- **A path is the value of a prop** (`types.path()`), saved whole. That gives
  defaults from code, reset, variants, shared objects and one undo step per drag
  without new systems. It is never keyframed (`isNonSequencablePropPath`).
- **An animation clip plays it.** `SequenceClipTrack.source.pathProp` names the
  prop, and the source's times go from 0 to 1. Moving, trimming, looping, page
  mode, add mode and "driven by clip" are what clips already had.
- **The strip unfolds under the clip**, not in a pane of its own: one playhead,
  and the path next to everything else that moves.
- **Look keys of their own**, not a look per point, so the look can change where
  the path has no point. A key is saved as a share of the time between two
  points, so it moves along when they are retimed.
- **The maths is in core** (`backstage/shared/src/paths/`), since core plays
  clips. Lite has none of it: `checkLiteBundles.ts` checks.
- **Objects can be looked at by their own position only.** Core doesn't know
  about parents. Objects with a moving parent need world positions from the
  Three.js package, which isn't built.

- **Closing a path doesn't change the look before its last point.** The turn
  from the last look key back to the first happens on the way from the last
  point to the first (`turnBackTime()`). It used to start right at the last key,
  so a camera that was to stay on an object turned away from it for the rest of
  the path.
- **The Camera view is a pane of the Three.js extension**, not of paths, since
  it helps with any work in orbit mode. It has the page draw a frame with the
  scene camera and copies the canvas, so it has the page's post-processing and
  works with WebGL and WebGPU.
- **Move and Aim in the Camera view work on any camera** that Backstage has. One
  that a clip has on a path now changes the path, any other its own transform
  props: writing those would do nothing while a clip plays them.

## Where things are

| Part                          | Where                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| The value and its defaults    | `shared/src/paths/pathValue.ts`                                                                                    |
| Curve, timing, look, together | `createPathCurve.ts`, `createPathTiming.ts`, `createPathLook.ts`, `createPathSampler.ts` (cached by value) there   |
| Edits, all pure               | `editPath.ts`, `editPathAtTime.ts` there                                                                           |
| Fitting a path to a move      | `fitPath.ts` there                                                                                                 |
| Merging two people's edits    | `mergePaths.ts` there: per point and per look key                                                                  |
| Which props a path sets       | `shared/src/sequence/pathOnObject.ts`; finding the path to play: `readPathToPlay.ts`                               |
| Playing from code             | `core/src/samplePath.ts`                                                                                           |
| The strip                     | `studio/src/paths/`                                                                                                |
| Path settings                 | `studio/src/paths/PathSettings.tsx`, opened from the clip's row and bar, and from Details                          |
| The eyedropper                | `studio/src/paths/objectPicking.ts` asks a viewport (`pathTools.addObjectPicker()`); `threejs/src/objectPicker.ts` |
| Dragging a camera's view      | `packages/threejs/src/cameraDrag.ts`, and what it changes in `cameraEdit.ts`                                       |
| The Camera view               | `packages/threejs/src/cameraViewPane.ts`                                                                           |
| Orbit mode and dragging       | `packages/threejs/src/path*.ts`. They use `pathTools` from Studio, so the extension has no copy of the maths       |
| From a GLB                    | `packages/threejs/src/pathFromGLB.ts`, and the Blender add-on `docs/public/backstage_paths.py`                     |
| Demo                          | `packages/playground/src/shared/camera-paths/`                                                                     |

## Agents

`backstage/studio/src/ai/pathProps.ts` has what the MCP tools say about a path
(`PATH_FORMAT`, `pathTimes`) and its checks. `setStatic` takes only the fields
that change, and says what is wrong where `toPathValue()` would leave it out.
Keep `PATH_FORMAT`, `INSTRUCTIONS` in `mcpCore.ts` and the `backstage-studio`
skill in step. `yarn evals` has four path requests (`EVAL_ONLY=path:`).

## What was measured

**Blending the look.** 361 random blends from a target to "ahead", 1.4 to 3 s
each, without targets within 3 units of the camera. Fastest turn during the
blend, in degrees per second:

| Method                                                            | Median | 95th percentile | Worst   |
| ----------------------------------------------------------------- | ------ | --------------- | ------- |
| Move the look-at point from one to the other                      | 52     | 440             | 3802    |
| Rotate straight from one direction to the other                   | 47     | 193             | 2261    |
| Turn and tilt separately, shortest way each frame                 | 47     | 5444            | 10119   |
| **Turn and tilt separately, one side chosen for the whole blend** | **47** | **159**         | **199** |

The side is chosen when the path is built, so scrubbing stays exact. A target
very close to the path turns the camera fast with any method, so the strip marks
those places.

**Blender's exporter** (5.0 and 5.3): a curve arrives as an empty node, hence
the add-on, which hooks into the exporter. An animated camera arrives with a
keyframe per frame, also when it follows a curve and tracks an empty.

## Known limits

- Looking straight up or down has no defined turn, so the tilt stops just under
  90°.
- Automatic curves reach past the next point: raising one by 3 units moved the
  path 0.37 two spans away. Handles stop that.
- Dragging one dot also moves the dots without a time of their own. That suits
  "slower until here, faster after".

## Left out

- Animating the path's shape, or blending two paths.
- Easing per span: it makes the speed jump at points. Waits and arrival times
  cover it.
- Smoothing that depends on past frames: scrubbing would no longer be exact.
- The lens: the camera has `focalLength` to keyframe.
