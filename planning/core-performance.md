# Core performance

Status: Ash accepted the recommendations below on 2026-12-31. Steps 1 to 3 were
merged into `main` the same day, and so were items 1 and 2 of step 4. The
prototype of the first three is on `spike/core-perf-review`. Covers
`backstage/core`, `packages/dataverse` and the parts of `backstage/shared` they
use.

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

On `feature/dataverse-rewrite`: `16615f98`, `ba055d32`, `e372a0e9`, and the
fixes of the review: `9fadb35b`, `5b0d7355`, `41244a52`, `6c53740e`, `755552f8`

- One object per prism, hot or cold (`BasePrism.ts`, `prism.ts`). Dependencies
  are kept in an array in the order they are read, with the value they had when
  read, and only the stale one is checked.
- Dependents are objects, not closures; one dependent needs no Set.
- `AtomPrism` reads its path directly. Scopes, pointers and prisms of an atom
  are made when first used. A pointer's path and cached prism live on the
  proxy's target, not in WeakMaps.
- Cold prisms remember their value for the length of one outermost read, unless
  an atom, a source or a hot prism's state changes, or a hot prism turns cold,
  during it.

The hard part is a prism that changes things while it is calculated, a pattern
Studio uses (`valToAtom`, `prism.effect`). The prototype still got these wrong,
and there are tests for them now, most in `reentrancy.test.ts`:

- It threw when a prism lost its last listener while it checked its
  dependencies.
- It could keep a value or a dependency of a calculation that another one had
  interrupted, and so miss a later change.
- A prism that read the same thing before and after changing it kept a value
  made of both.
- What a listener read while a prism was calculated became a dependency of that
  prism, as on `main`. That could end in endless recursion.
- A cold read could mix old and new values of a `prism.source()` that changed
  during it.
- Walking the keys of a pointer, as `JSON.stringify()` does, never ended.

To avoid them, only the update of a prism that finishes last counts, and a prism
calculates again if something it read changed in the meantime.

A second review found six more things that `main` does right. They're fixed,
with tests:

- An effect, or the subscription to a source, that read its own prism while that
  turned hot started 50 times, and 49 were never cleaned up.
- A prism that turned hot again while it turned cold let go of the dependencies
  it had just subscribed to, and missed their changes.
- A cold read could keep a value that a listener had read halfway through a
  change, or that was based on a hot prism that had turned cold since.
- What the cleanup of an effect or a source read became a dependency of the
  prism being calculated.
- A listener added during a change wasn't always told about it.
- Assigning to a prop of a pointer named `path` or `root` changed where it
  points.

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

"All" is the prototype. Today's core runs as fast on step 3's branch as on the
prototype's dataverse. `main` against that branch, the first six built and the
rest from source:

| Scenario                       | `main` | Step 3 |      |
| ------------------------------ | ------ | ------ | ---- |
| Start 1,000 × 10               | 99 ms  | 72 ms  | 1.4× |
| Play 200 × 10                  | 0.33   | 0.21   | 1.6× |
| Play 1,000 × 3                 | 1.14   | 0.41   | 2.8× |
| Play 200 clips                 | 0.55   | 0.39   | 1.4× |
| `onChange` per prop, 200 × 10  | 1.09   | 0.39   | 2.8× |
| Edit 1 static of 500           | 2.3    | 0.77   | 3.0× |
| Scrub 200 × 10                 | 0.33   | 0.22   | 1.5× |
| `val(obj.props.x)` × 200, cold | 0.98   | 0.63   | 1.6× |
| Garbage per frame, 1,000 × 3   | 741 KB | 264 KB | 2.8× |
| Memory per subscribed object   | 26 KB  | 19 KB  | 1.4× |

**What gets worse:**

- An edit of the ahistoric state (what undo skips) with 500 objects: 0.14 to 1.2
  ms, and 0.49 with step 3.
- Setting and reading the position of a sequence nobody listens to is faster,
  but makes 15 to 25% more garbage.
- 1 KB more gzipped (58.4 to 59.4).

### Step 4: what is left

Not prototyped. In the order I'd do them.

1. **lodash-es:** done, see below. It was 9 KB of core's 59 KB gzipped.
2. **Leaks when unloading:** done. A listener made with `onValuesChange` kept
   its object after `sheet.unload()`, about 10 KB each. Now nothing is kept.
   - What ends with its object: `onValuesChange()`, `onChange()` on its props,
     and `onChange()` of a visitor control. A panel's ends with the last of its
     objects. `onChange()` on a sequence ends with the sheet.
   - `detachObject()` does the same, as an object is removed the same way there.
   - What can't be ended: `onChange()` on a prism, and what dataverse and the
     React hooks subscribe to, as those don't say which object they are about.
     Nor is a listener that is added to an object after it was removed, or a
     bridge the page attached itself with `attachGsapSequenceBridge()`.
   - Two Three.js devtools share their state objects while one replaces the
     other. The last one to go detaches them now, not the first.
3. **Leaks with new keys.** An object made with a key never used before leaves
   about 4.5 KB behind after `detachObject` (16 KB now): its template,
   sub-pointers and registry entries.
4. **Making objects while Studio is attached** still copies the record each
   time, because the outline listens to it. Read, not measured.
5. **Ahistoric edits, clips, and `Sequence.position`,** which reads two cold
   prisms each time.
6. Studio-only code that ships in core: `RemoteSync` is 15 KB minified.

Found on the way, and true today as well: writing to a nested value that was
read (`obj.value.position.x = 7`) changes the default of every instance. A
sequence variant's static override is merged over the default's index by index
in arrays, so a path with fewer points in a variant also gets the default's
other points (`getEffectiveStaticOverrideForObject`).

### Without lodash-es

Core and core-lite from source, minified and gzipped:

|           | Before  | After   |
| --------- | ------- | ------- |
| core      | 58.6 KB | 49.7 KB |
| core-lite | 33.6 KB | 26.8 KB |

In its place are `isPlainObject`, `cloneDeep`, `mergeDeep` and `roundToDecimals`
in `backstage/shared/src/utils`, helpers that were there (`setDeepImmutable`,
`removePathFromObject`, `createDebouncedCallback`, which now keeps one timer
while it is scheduled again) and plain JavaScript. Where they differ from
lodash:

- `cloneDeep` and `mergeDeep` keep class instances and functions as they are.
  Lodash copied an instance, without its private fields.
- The tree of track ids has objects, not arrays, for numeric prop keys.

Studio still uses lodash-es, and so does `@unseenco/backstage/react`, which is
why the package still depends on it.

Checked: `fuzz.mjs` against `main` (14,000 steps, no differences),
`run.mjs --published` (no scenario slower, and core loads 20 to 30% faster),
both test suites, typecheck, lint, `yarn cli build` and its three checks, and
the compat tests. All of it again together with item 2, and 16 demos in a
browser: unloading and loading, hot reloads that remount components, Three.js,
React, GSAP, Anime.js, visitor controls and Lite.

## What behaves differently

The rows marked 3 come from step 3, and 4 from step 4; the others from steps 1
and 2.

| Change                                                                             | Step | Who could notice                                                         |
| ---------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------ |
| A record read cold (`val(sheet.objectsP)`) can gain keys later                     |      | Code that keeps the record to compare it                                 |
| Values read cold stay the same object until one changes, as when something listens |      | Code that writes to the values it reads: `val(obj.props).x *= 2` adds up |
| Linear segments are exact: `3.3`, not `3.2999974`                                  |      | Tests with the old numbers                                               |
| Far fewer callbacks that repeat the last values                                    |      | Code that relied on the extra call                                       |
| A prism that sets something it read may fire once more, or once less               | 3    | Prisms that aren't pure                                                  |
| A cold prism runs once per outermost read, not once per mention                    | 3    | Prisms that read plain variables that change during a read               |
| A prism that depends on itself logs one clear error, not 1,800                     | 3    | Nobody                                                                   |
| Props of class instances and the `length` of lists in atoms notify their listeners | 3    | Nobody found                                                             |
| What an `onStale()` listener reads isn't a dependency of a prism being calculated  | 3    | Nobody found                                                             |
| A prism is hot during its first calculation as a hot one: `isHot` is `true` in it  | 3    | Nobody found                                                             |
| Dependencies are checked in the order they were read, until one has changed        | 3    | Impure prisms: a dependency that is no longer needed isn't calculated    |
| A prism that keeps changing what it reads runs up to 6 times per read, not once    | 3    | Prisms that aren't pure                                                  |
| A prism that turns cold while it's calculated is calculated again, as a cold one   | 3    | Prisms with state that end their own subscription                        |
| Pointers made with a number in their path (`pointer({root, path: [1]})`) notify    | 3    | Nobody found                                                             |
| A pointer can't be frozen, has a `path` of its own, and isn't a plain object       | 3    | Code that looks inside pointers, such as lodash's `isPlainObject()`      |
| Cold chains of over about 1,250 prisms overflow the stack, not 2,600               | 3    | Nobody: hot ones can be longer than before (875, not 690)                |
| `isPointer()` of anything falsy gives `false`, not the value itself                | 3    | Nobody                                                                   |
| Two copies of this version of dataverse can read each other's pointers             | 3    | Nobody: it threw                                                         |
| `sheetObject.getValues()` gives values, not a pointer                              |      | Internal: `pathLane.ts`, `clipModel.ts`, adapted                         |
| Removing an object or sheet ends the listeners on it                               | 4    | Code that uses an object after it's removed                              |
| Copies of dataverse share a new global, `…_v2`, so don't notify older versions     | 3    | Pages that mix this version with an older one                            |

Core's published types are unchanged, and so are dataverse's, except that
`pointer` and `prism` of an `Atom` are getters now. Ash is the only user, so
nothing needs a migration.

## How it was checked

On `feature/core-values`, so steps 1 and 2 alone:

- 3,270 unit tests, 2,986 in Lite mode, typecheck, lint and the check of the
  Lite bundles.
- `fuzz.mjs`: 42,000 steps, now also with shared objects, sheet props, three
  variants, changing options and unloading. No differences.
- 5,400 random edits in Studio in Jest, with undo, variants and keyframes, gave
  the same values and callbacks as `main`.
- Not run: `yarn cli build`, the compat tests, and Studio in a browser.

On `feature/dataverse-rewrite`, so with today's core:

- 3,324 unit tests, 3,040 in Lite mode, typecheck, lint and the check of the
  Lite bundles.
- `graph.mjs`: 1.6 million steps on random graphs of prisms against a
  from-scratch calculation, no wrong value. Half of them with prisms that set
  the atom, throw or end subscriptions while they are calculated, and listeners
  that read at once. `main` and the prototype crash in that half.
- `fuzz.mjs` against `main` (210,000 steps) and the library before step 1
  (14,000): no differences. The same for 6,000 random edits in Studio in Jest.
- `edge.mjs`: 5 of 31 cases differ from `main`. All are in the table above.
- The tests outside `prism/` once with every remembered cold value calculated
  again: always the same, but for two that hold new functions.
- 27 conditions in `prism.ts` and `Atom.ts` taken out one by one: a test or
  `graph.mjs` fails each time.
- Two copies of dataverse on one page, in Node.
- The second review, with throwaway fuzzers: 1.5 million steps on random graphs
  with effects, sources, state and scopes, also with prisms from two copies of
  dataverse; 66,000 random graphs step by step against `main`; and 400,000 cold
  reads with changes in the middle. What still differs is the order in which
  listeners of different prisms are called, and values in the middle of a
  change.
- The second review's fixes don't change the timings (all within 3%).
- In a fresh clone: `yarn cli build` and its three checks, docs build, lint,
  typecheck, both test suites and the compat tests.
- Studio in a browser, 18 demos: playing, scrubbing, edits, undo, keyframes,
  clips, camera paths, variants, shared objects, orbit mode, hot reloading, and
  reloading the page. Nothing that `main` does better. Not tried: publishing,
  saving a version, remote mode.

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
| Kept per object unloaded while subscribed    | 47 KB                 | 9 KB, 0 now    |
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

1. **Merge steps 1 and 2:** done, 2026-12-31.
2. **Use it in Studio for a few days,** on a client site too.
3. **Merge step 3:** done, 2026-12-31, before step 2 above. It's the risky one,
   as everything in Studio runs on it, so that use is still to come.
4. **Then step 4,** each its own change. Items 1 and 2 are done.

## Decided

1. **Two merges:** steps 1 and 2, then step 3.
2. **`sheet.unload()` ends the listeners of its objects** (step 4, done). It
   fixes the leak, but a listener no longer survives an unload.
3. **lodash-es goes from core** (step 4, done).

## Benchmarks

In `devEnv/bench/`, from any checkout:

```sh
node devEnv/bench/run.mjs --compare ../other     # every scenario, both checkouts
node devEnv/bench/run.mjs --published            # the built package, not the source
node devEnv/bench/profile.mjs play/200x10        # where the time goes
node devEnv/bench/fuzz.mjs ../other              # same values and callbacks?
node devEnv/bench/graph.mjs                      # are prisms right, also impure ones?
node devEnv/bench/edge.mjs . ../other            # edge cases of dataverse that differ
node --expose-gc devEnv/bench/stress.mjs         # leaks and limits
node devEnv/bench/browser.mjs out . ../other     # pages to open in a browser
```

Times vary by about 10% between runs. On a processor with fast and slow cores,
keep it on the fast ones. Use `--jobs 1` for numbers to quote.
