---
title: Linked props
order: 6
---

# Linked props

One thing on screen is often made of several objects: a box and the appearance
it shares with others, say. **`showPropsOf`** shows other objects' props in one
object's Details pane, so people edit them where they look for them.

It only changes what Studio shows. Edits and keyframes still go to the
**source** objects, and nothing about the link is saved.

These three speakers are painted by one **Finish** object. Click any of them:
its own props come with the finish below them.

<Demo name="shared-props" panes="details" select="Range::Speakers / Tone 3" />

## At creation time

```ts
import { getProject, types } from '@unseenco/backstage'
import state from './state.json'

const sheet = getProject('My Project', { state }).sheet('Scene')

const appearance = sheet.object('Appearance', {
  color: types.rgba({ r: 0.2, g: 0.6, b: 1, a: 1 }),
  borderRadius: types.number(8, { range: [0, 40] }),
})

const box = sheet.object(
  'Box / Hero',
  { position: { x: 0, y: 0 } },
  { showPropsOf: [appearance] },
)
```

The linked props appear in a section titled with the source object's key. Click
the title to select that object.

The link doesn't copy values into `box`. Read them from the object that has
them: `appearance.onValuesChange(…)`.

## After creation

```ts
box.showPropsOf([appearance]) // replaces the links
box.getShowPropsOf() // the linked objects
box.showPropsOf([]) // clears them
```

The linked objects must be other objects of the same sheet instance.

To share _values_ between objects on different sheets, use
[shared objects](./shared-objects.md).

## Three.js shared materials

When two `autoAddObject()` meshes use one `Material`, the Three.js extension
puts the material's props on their own object and links both meshes to it this
way. See
[Shared materials](../integrations/three-js-materials.md#shared-materials).

## API

[`ISheetObject.showPropsOf`](/api/backstage-core),
[`getShowPropsOf`](/api/backstage-core)
