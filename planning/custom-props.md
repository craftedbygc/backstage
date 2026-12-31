# Custom prop types

**Status:** accepted by Ash and built on 2026-12-29. Ticket `n104`. Docs:
`docs/guide/extend/custom-props.md`.

A project or extension can declare its own prop type, or put its own control on
an existing one. There are two halves, joined by a name such as `acme/dial`:

- **Core** says what the value is. It ships in production and knows nothing
  about Studio.
- **Studio** says how to edit it. It is registered by an extension.

## API

```ts
// props.ts: runs in production
import {types} from '@unseenco/backstage'

// An existing type with its own control. Value, saved state, keyframes and
// options stay those of the number.
export const dial = (value: number) =>
  types.custom('acme/dial', {extends: types.number(value, {range: [0, 360]})})

// A new value: any JSON.
type Curve = [number, number, number, number]
export const curve = (value: Curve) =>
  types.custom('acme/curve', {
    default: value,
    // Checks saved values. `undefined` means "not valid, use the default".
    sanitize: (json): Curve | undefined => (isCurve(json) ? json : undefined),
    // Optional. Without it a keyframe holds its value until the next one.
    interpolate: (a, b, t) => a.map((n, i) => n + (b[i] - n) * t) as Curve,
    // Optional: tells coding agents what to write.
    format: '[x1, y1, x2, y2], x from 0 to 1',
  })

sheet.object('Lamp', {angle: dial(90), falloff: curve([0.4, 0, 0.2, 1])})
```

```ts
// studio.ts: only loaded with Studio
import studio, {definePropEditor} from '@unseenco/backstage/studio'

const dialEditor = definePropEditor<number>({
  type: 'acme/dial',
  mount({node, prop, signal}) {
    const input = document.createElement('input')
    input.type = 'range'
    input.max = '360'
    node.append(input)

    input.addEventListener('input', () => prop.scrub(input.valueAsNumber))
    input.addEventListener('change', () => prop.set(input.valueAsNumber))
    prop.onChange(({value}) => (input.value = String(value)), {signal})
  },
})

studio.extend({id: 'acme', propEditors: [dialEditor]})
```

Three.js, built on the same two halves:

```ts
import {autoAddObject, hdrFile, loadHdr} from '@unseenco/backstage/threejs'

// Every scene gets an `environment` prop: drop an .hdr on it. Nothing to wire.
autoAddObject(scene, sheet)

// Or by hand
const look = sheet.object('Look', {sky: hdrFile('studio.hdr')})
look.onValuesChange(async ({sky}) => {
  const url = project.getAssetUrl(sky)
  scene.environment = url ? await loadHdr(url) : null
})
```

`types.file()` also gets `accept: ['.hdr']`, which limits the file picker and
what can be dropped. `hdrFile()` uses it.

## Core

- `types.custom(name, options)` is the only new factory. `options` has either
  `extends` or `default` + `sanitize`. Both forms take `label` and
  `editorOptions`, JSON passed to the editor.
- `extends` takes any simple type, including another custom one. It may add
  `sanitize`, which runs after the base type's own check, and `interpolate`.
  Compounds are refused with an error that says so: each sub-prop has its own
  keyframes, so one control over them needs different editing tools.
- The config keeps the base's `type` (`'number'`) and gains
  `custom: {name, editorOptions, format, keyframes}`. Everything that switches
  on `type` keeps working without knowing about custom types. A new value has
  `type: 'custom'`.
- A new value is replaced whole. Layers are merged key by key today, which would
  mix two values of an object-shaped type, so these are marked as one value.
- Keyframes: allowed, holding unless `interpolate` is given. `keyframes: false`
  turns them off, as for paths.

## Studio

`IExtension.propEditors` is a list of `{type, layout?, mount}`. `mount` works
like a pane's: plain DOM, so any framework, and it may return a cleanup.

`prop` is the read and write access:

| Member                                | What it does                                    |
| ------------------------------------- | ----------------------------------------------- |
| `value`, `mixed`, `label`             | Now. `mixed`: several objects that differ.      |
| `onChange(fn, {signal})`              | Runs now and on each change, from any source.   |
| `scrub(value)`                        | Shows a value while dragging. Not an undo step. |
| `set(value)`                          | Writes it: one undo step, ending a scrub.       |
| `discard()`                           | Ends a scrub, back to the value before it.      |
| `uploadAsset(file)`, `getAssetUrl(v)` | For types that hold files.                      |

These are the editing tools the built-in controls use, so keyframes at the
playhead, variants, linked props, several selected objects, the context menu and
"revert" work with nothing to do in the editor. The same editor is used in
Details, in a keyframe's popover and in `studio.ui.renderProp()`.

`layout: 'block'` puts the control under the label at any height; the default,
`'row'`, is one 32px row.

**No editor registered.** An extended type shows its base type's control. A new
value shows as read-only text, with a tooltip that names the missing type. It
can still be keyframed, reset and reverted. The editor appears as soon as an
extension registers it. An editor that throws is replaced the same way.

## What else it touches

- **Saved state:** an extended type saves exactly what its base does, so adding
  or removing a control never touches saved values. A new type saves its JSON; a
  value `sanitize` refuses is ignored, not deleted. The type's name isn't saved.
- **Agent tools:** `describeObject` adds `custom: 'acme/dial'` and `format`.
  `setStatic` and `animateProp` work on both kinds; `sanitize` decides what is
  accepted, and `format` is the hint when it isn't. File props stay read-only to
  agents.
- **Lite:** both halves work. There are no keyframes, so `interpolate` is
  unused.
- **Merging versions:** two people's changes to one object-shaped value are
  still merged key by key, because the merge only sees saved JSON. `sanitize`
  catches a result that isn't valid.

## Found while planning

Studio doesn't count files in `types.file` props as used, unless they are in a
keyframe: `getAllPossibleAssetIDs()` only recognises images. An uploaded file is
deleted from the browser on the next load, and left out of the exported zip. The
HDR case needs this fixed, so it is part of this ticket.

## Three.js

- `autoAddObject(scene)` adds `scene.environment`, an `hdrFile()`. Empty keeps
  the environment the code set; clearing a picked file goes back to it.
- The loader is three's `HDRLoader`, imported when the first file is loaded.
- `buildExtension()` registers the editor: a tone-mapped thumbnail, pick, drop
  and clear.

## Left out

- Replacing the control of every number or colour: too easy to break Studio
  with.
- `.exr`, and using the file as the visible background.
- Giving an editor the other props of its object. Add it when an editor needs
  it.

## Demo

`custom-props` in the playground has a new kind of value, a focal point, and two
extended types: a font menu (`types.string`) and brand swatches (`types.rgba`).
Its gradient became the built-in `types.gradient()`. `materials-and-cameras` is
lit by an `.hdr` file. Its two files are generated by
`packages/playground/devEnv/makeHdrFiles.ts`.
