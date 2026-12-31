# Core performance

Status: Ash accepted the recommendations below on 2026-12-31. Steps 1 and 2 are
on the branch `feature/core-values`, ready to merge. Next is step 3, after a few
days of using them. It's prototyped, with the rest, on `spike/core-perf-review`.
Covers `backstage/core`, `packages/dataverse` and the parts of
`backstage/shared` they use.

**In short.** Keep the architecture and the public API, and rewrite two parts:
how an object works out its values, and the inside of dataverse. The prototype
does both and passes every test. Land it in two merges: values first (steps 1
and 2, most of the gain at little risk), dataverse second (step 3).

| Published package                       | Now     | Steps 1–2 | All     |     |
| --------------------------------------- | ------- | --------- | ------- | --- |
| Start 200 objects × 10 props            | 46 ms   | 26 ms     | 23 ms   | 2×  |
| Start 1,000 objects × 10 props          | 334 ms  | 93 ms     | 69 ms   | 5×  |
| Play 200 objects × 10 props, per frame  | 1.29 ms | 0.33 ms   | 0.22 ms | 6×  |
| Play 1,000 objects × 3 props, per frame | 8.9 ms  | 0.96 ms   | 0.42 ms | 21× |
| Garbage per frame, 200 × 10             | 897 KB  | 235 KB    | 137 KB  | 7×  |
| Memory per subscribed object            | 56 KB   | 26 KB     | 19 KB   | 3×  |
| Drag a keyframe, 500 objects, per edit  | 30 ms   | 2.6 ms    | 1.0 ms  | 29× |

In Chrome, as a mid-range Android phone:

| Source, minified          | Now    | All     |      |
| ------------------------- | ------ | ------- | ---- |
| Start 200 × 10            | 100 ms | 40 ms   | 2.5× |
| Play 200 × 10, per frame  | 3.9 ms | 0.63 ms | 6×   |
| Start 1,000 × 3           | 615 ms | 54 ms   | 11×  |
| Play 1,000 × 3, per frame | 23 ms  | 1.3 ms  | 18×  |

## What is slow, and why

### Starting

1. **Making objects is quadratic.** Every `sheet.object()` copies the sheet's
   whole record of objects, and the template's, to add one key. 3,000 small
   objects take 2 s to make. `unload()` has the same problem.
2. **Adding instances of a sheet is quadratic.** Each new instance replaces the
   template's config, so the objects of all existing instances recalculate and
   fire. 60 instances of 20 objects, one per frame: 36,600 callbacks where 1,200
   are needed.
3. **So are transient and `persist: false` props.** Each object with one copies
   the sheet's state to strip it, even if there is nothing to strip: 740 ms for
   1,000 objects.
4. **Each object is heavy.** Four or five atoms, each with its pointer, prism
   and scope made up front, about 13 bound logger functions, and 22 to 25 prisms
   once subscribed. Each of those has a handle, two Sets, a Map, a scope and
   three closures.
5. **Loading the module** takes 15 ms in Node, 6 of them for one `Intl.Collator`
   that only Studio's outline uses. In Chrome it costs next to nothing, so this
   helps servers and tests, not visitors.

### Every frame

1. **Three to five merges per object**, even when the layers are empty, and then
   a write into an atom so a pointer can be read from it.
2. **Values pass through too many prisms** between the playhead and the
   listener, and the prism that runs every frame also checks everything that
   only an edit changes.
3. **Dependencies are read twice** after each calculation: to calculate, and to
   record what they were.
4. **Colours are converted to OkLab every frame**, both ends of the segment.
   Linear segments go through the bezier solver.

### Every edit

Statics and tracks were read from the whole sheet's state, so an edit of one
object recalculated all of them, up to and including their callbacks.

### Reading without subscribing

`val(obj.props.x)` on an object nobody listens to works out everything from
nothing, several times over, since cold prisms remember nothing: 57 µs a read.

## The changes

Commits are on `spike/core-perf-review`.

### Step 1: quick wins

`d0edcbce`, `2e5af940`

- Add to and delete from the records of objects, sheets and templates in place
  while nothing listens to them.
- Skip merging an empty layer. Cache a colour's OkLab value and a config's
  non-persisting props. Make loggers and the collator on first use.
- `useDefineForClassFields: false`. The published core has 140 `defineProperty`
  calls for class fields. Dataverse has none, as it targets ES6.

### Step 2: how an object works out its values

`cae3aa1a`, `55d33ad1`, `5fc30f6d`, `7f7bc8c8`, `b7704c29`

- One atom per object holds the layers set by code (`initial`, `session`,
  `visitor`, `remote`).
- Two prisms per object for its values. One depends on everything an edit
  changes. The other runs every frame, and depends only on that and the
  position.
- All of an object's tracks are written straight into the values below them
  (`createTracksReader.ts`). Keyframes are read by a class instead of a closure
  per segment, with a shortcut for linear ones.
- An edit elsewhere on the sheet gives each object the same saved values as
  before, so it stops there. A new instance with the same config and options
  doesn't start the others over.
- `getValues()` returns a prism of values, not of a pointer to an atom. Objects
  without clips make no clip prisms.

### Step 3: leaner dataverse

`200557b7`, `1f677b6d`, `ebaa1ef1`

- One class for hot and cold prisms (`BasePrism.ts`). Dependencies are kept in
  an array in the order they are read, with the value they had when read, and
  only the stale one is checked.
- Dependents are objects, not closures; one dependent needs no Set.
- `AtomPrism` reads its path directly. Scopes, pointers and prisms of an atom
  are made when first used. A pointer's path and cached prism live on the
  proxy's target, not in WeakMaps.
- Cold prisms remember their value for the length of one outermost read.

**Don't merge `200557b7` without the two commits after it.** The review found
that it broke prisms that change things while they are calculated, a pattern
Studio uses (`valToAtom`, `prism.effect`): listeners went silent for good, and
one case threw. No existing test caught it. `reentrancy.test.ts` does now.

### Gains

Median ms, published package, Node 26, i9-14900HX, one scenario at a time. For
steps 1–2, dragging a keyframe, the transient and the instances are from source.

| Scenario                       | Now   | Steps 1–2 | All  |
| ------------------------------ | ----- | --------- | ---- |
| Start 1,000 × 10, no animation | 264   | 47        | 36   |
| Start 3,000 small              | 2,160 | 141       | 79   |
| Start 1,000 with a transient   | 740   | 127       | 115  |
| Add 60 instances × 20          | 1,535 | 71        | 64   |
| Play 1,000 × 10                | 13.2  | 1.94      | 1.19 |
| Play 200 colours × 4           | 1.82  | 0.31      | 0.20 |
| Play 20 sheets × 20            | 3.18  | 0.78      | 0.42 |
| Play 200 clips                 | 1.04  | 0.55      | 0.40 |
| `onChange` per prop, 200 × 10  | 4.76  | 0.98      | 0.40 |
| Scrub 200 × 10                 | 1.26  | 0.33      | 0.20 |
| `initialValue` on 200          | 1.18  | 0.68      | 0.36 |
| Edit 1 static of 500           | 5.5   | 2.0       | 0.65 |
| `val(obj.props.x)` × 200, cold | 11.4  | 0.95      | 0.60 |

**What gets worse:**

- An edit of the ahistoric state (what undo skips) with 500 objects: 0.14 to 1.2
  ms, and 0.49 with step 3.
- Setting and reading the position of a sequence nobody listens to is faster,
  but makes 15 to 25% more garbage.
- 1 KB more gzipped (58.4 to 59.4).

### Step 4: what is left

Not prototyped. In the order I'd do them.

1. **lodash-es** is about 9 KB of the 59 KB gzipped. Core needs little of it.
   This is an estimate, made with stand-ins for its functions.
2. **Leaks when unloading.** A listener made with `onValuesChange` keeps its
   object after `sheet.unload()`: about 9 KB each (47 KB now).
3. **Leaks with new keys.** An object made with a key never used before leaves
   about 4.5 KB behind after `detachObject` (16 KB now): its template,
   sub-pointers and registry entries.
4. **Making objects while Studio is attached** still copies the record each
   time, because the outline listens to it. Read, not measured.
5. **Ahistoric edits, clips, and `Sequence.position`,** which reads two cold
   prisms each time.
6. Studio-only code that ships in core: `RemoteSync` is 15 KB minified.

Found on the way, and true today as well: writing to a nested value that was
read (`obj.value.position.x = 7`) changes the default of every instance.

## What behaves differently

The rows marked 3 come with step 3; the others are on `feature/core-values`.

| Change                                                                             | Step | Who could notice                                                         |
| ---------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------ |
| A record read cold (`val(sheet.objectsP)`) can gain keys later                     |      | Code that keeps the record to compare it                                 |
| Values read cold stay the same object until one changes, as when something listens |      | Code that writes to the values it reads: `val(obj.props).x *= 2` adds up |
| Linear segments are exact: `3.3`, not `3.2999974`                                  |      | Tests with the old numbers                                               |
| Far fewer callbacks that repeat the last values                                    |      | Code that relied on the extra call                                       |
| A prism that sets something it read may fire once more, or once less               | 3    | Prisms that aren't pure                                                  |
| A cold prism runs once per outermost read, not once per mention                    | 3    | Prisms that read something that changes meanwhile                        |
| A prism that depends on itself logs one clear error, not 1,800                     | 3    | Nobody                                                                   |
| Props of class instances inside atoms notify their own listeners                   | 3    | Nobody found                                                             |
| `sheetObject.getValues()` gives values, not a pointer                              |      | Internal: `pathLane.ts`, `clipModel.ts`, adapted                         |
| Two copies of dataverse on a page share a new global, `…_v2`                       | 3    | Pages that mix this version with an older one                            |

Core's published types are unchanged. In step 3, `_onPointerValueChange` of
atoms has to become private again. Ash is the only user, so nothing needs a
migration.

## How it was checked

On `feature/core-values`, so steps 1 and 2 alone:

- 3,270 unit tests, 2,986 in Lite mode, typecheck, lint and the check of the
  Lite bundles.
- `fuzz.mjs`: 42,000 steps, now also with shared objects, sheet props, three
  variants, changing options and unloading. No differences.
- 5,400 random edits in Studio in Jest, with undo, variants and keyframes, gave
  the same values and callbacks as `main`.
- Not run: `yarn cli build`, the compat tests, and Studio in a browser.

On `spike/core-perf-review`, with step 3:

- 3,273 unit tests, 2,990 in Lite mode, typecheck, lint, `yarn cli build` and
  its three checks, and the compat tests.
- `fuzz.mjs`: the same 14,000 random steps on both versions, with layers, state
  edits, clips, variants, detaching and reconfiguring. No differences in values
  or in callbacks that carry a change.
- `graph.mjs`: 48,000 steps on random graphs of prisms against a from-scratch
  calculation, no wrong value. `edge.mjs`: 31 edge cases of dataverse; the six
  that differ are in the table above.
- Two copies of dataverse on one page, in Node.
- Studio in Chrome: playing, editing a value, undo, dragging a keyframe. The
  review also opened the R3F, GSAP, Anime.js, clips, variants, shared objects,
  lifecycle and camera path demos, without errors.
- Steps 1 and 2 without step 3: unit tests, typecheck and build.

Not checked: hot reloading, real client sites, benchmarks with Studio attached,
with real React hooks, or with GSAP and Anime.js timelines attached.

## Stress tests

| Test                                         | Now                   | All            |
| -------------------------------------------- | --------------------- | -------------- |
| 10,000 objects made and detached, new keys   | 1.6 → 6.0 s per 2,000 | 0.04 s, steady |
| Kept per object unloaded while subscribed    | 47 KB                 | 9 KB           |
| Kept per object unloaded after unsubscribing | 0                     | 0              |
| 300 sheets × 20 objects: start, frame        | 694 ms, 69 ms         | 96 ms, 4.9 ms  |
| Deepest chain of prisms before an overflow   | under 1,000           | over 1,000     |

## Why not start again

Reading the tracks and nothing else, with no prisms, tickers or listeners, takes
0.14 ms a frame for 200 × 10, 0.18 for 1,000 × 3 and 0.72 for 1,000 × 10. The
prototype's whole frames take 0.2, 0.4 and 1.2 ms. So a different reactive core
could win at most another 0.1 to 0.5 ms, and Studio, the React hooks and the
Three.js, GSAP and Anime.js bridges would all have to move to it.

## Order

1. **Merge steps 1 and 2:** `feature/core-values`.
2. **Use it in Studio for a few days,** on a client site too.
3. **Merge step 3,** with its fixes. This is the risky one: everything in Studio
   runs on it.
4. **Then step 4,** each its own change.

## Decided

1. **Two merges:** steps 1 and 2, then step 3.
2. **`sheet.unload()` ends the listeners of its objects** (step 4). It fixes the
   leak, but a listener no longer survives an unload.
3. **lodash-es goes from core** (step 4), after the rest.

## Benchmarks

In `devEnv/bench/`, from any checkout:

```sh
node devEnv/bench/run.mjs --compare ../other     # every scenario, both checkouts
node devEnv/bench/run.mjs --published            # the built package, not the source
node devEnv/bench/profile.mjs play/200x10        # where the time goes
node devEnv/bench/fuzz.mjs ../other              # same values and callbacks?
node devEnv/bench/graph.mjs                      # are prisms right?
node devEnv/bench/edge.mjs . ../other            # edge cases of dataverse that differ
node --expose-gc devEnv/bench/stress.mjs         # leaks and limits
node devEnv/bench/browser.mjs out . ../other     # pages to open in a browser
```

Times vary by about 10% between runs. On a processor with fast and slow cores,
keep it on the fast ones. Use `--jobs 1` for numbers to quote.
