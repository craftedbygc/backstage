# Prop types

Props are declared when you call `sheet.object()` or `sheet.props()`. Import constructors from `@unseenco/backstage`:

```ts
import {types} from '@unseenco/backstage'
```

## Shorthand vs explicit

```ts
sheet.object('key', {x: 0}) // number inferred

sheet.object('key', {
  x: types.number(0, {range: [0, 10], label: 'X'}),
})
```

`range` guides the Studio UI; it is not a runtime clamp unless you enforce it in `onValuesChange`.

## Number precision

Studio number inputs round and format using a resolved **precision** (decimal places):

- **Project default** — pass `numberPrecision` to `getProject()`. Without it, Studio uses the Number precision in its [Settings](./studio.md#project-settings) (default **3**).
- **Per prop** — `types.number(default, {precision: 2})` overrides the project default for that prop.

```ts
const project = getProject('My Project', {numberPrecision: 2})

sheet.object('Fine', {
  // Uses project default (2 here)
  coarse: types.number(0),
  // Overrides to 4 decimals in Studio
  exact: types.number(0, {precision: 4}),
})
```

See [Projects](./projects.md) for where project config lives.

## Common types

| Type | Purpose |
| --- | --- |
| `types.number(default, opts?)` | Sliders, scrubbing, keyframed floats |
| `types.compound({ ... })` | Grouped props (e.g. `rotation.x/y/z`) |
| `types.boolean(default, opts?)` | Toggles |
| `types.string(default, opts?)` | Text; optional custom `interpolate` |
| `types.stringLiteral(default, labels, opts?)` | Enum / radio / switch UI |
| `types.rgba(default?)` | Colors |
| `types.path({points}, opts?)` | A line to move a camera or object along (see [Camera paths](./camera-paths.md)) |
| `types.image(default, opts?)` | Image assets (see [Assets](./assets.md)) |
| `types.file(default, opts?)` | Other files, such as a `.glb` model |

### Angles in degrees

```ts
types.number(Math.PI / 2, {display: 'degrees'}) // shown as 90°
```

Studio shows and edits the value in degrees. The value your code gets, the saved state, `range` and `nudgeMultiplier` stay in radians.

### Grouping a long list

`groups` puts the props of a compound under collapsible headings in the details panel:

```ts
types.compound(
  {color: types.rgba(), opacity: 1, sheen: 0, sheenRoughness: 1},
  {
    groups: [
      {label: 'Surface', props: ['color', 'opacity']},
      {label: 'Sheen', props: ['sheen', 'sheenRoughness'], collapsed: true},
    ],
  },
)
```

It only changes how the list looks. Values and prop paths stay the same, so you can regroup a list that already has saved values. Props in no group come first.

### String literals and switches

```ts
types.stringLiteral('a', {a: 'Option A', b: 'Option B'})
```

It shows as a menu. For a switch, pass `{as: 'switch'}` as the third argument, which also takes a `label`:

```ts
types.stringLiteral('a', {a: 'Option A', b: 'Option B'}, {as: 'switch', label: 'Mode'})
```

## Sequencing

Props start **static**. Right-click in the Details Panel → **Sequence** to add tracks. Compound props can be sequenced as a group (**Sequence all**).

## Playground

Run `yarn playground` and open **`/shared/prop-types/`** for every prop type in one scene.

## API

Full prop-type surface: [backstage-core API](/api/backstage-core) (search for `types`).
