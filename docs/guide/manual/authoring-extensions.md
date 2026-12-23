# Authoring extensions

Studio extensions add toolbar items, panes, and custom editing tools. The API is
**experimental** and may change.

## Register an extension

```ts
import studio from '@unseenco/backstage/studio'

studio.extend({
  id: 'my-extension',
  toolbars: {
    global: (set, studio) => {
      set([
        {
          type: 'Icon',
          title: 'Hello',
          svgSource: '<svg>...</svg>',
          onClick: () => studio.createPane('my-pane'),
        },
      ])
      return () => {} // cleanup: runs when the toolbar is torn down
    },
  },
  panes: [
    {
      class: 'my-pane',
      mount: ({paneId, node}) => {
        node.textContent = `Pane ${paneId}`
        return () => {} // unmount
      },
    },
  ],
})
```

Toolbar functions must return a cleanup function, and pane `mount` must return
an unmount function. Call `set()` again whenever the items change. When
hot-reloading, pass `studio.extend(extension, {reconfigure: true})`, because
registering the same `id` twice throws.

## Toolbar items

| `type` | Shows | Key fields |
| --- | --- | --- |
| `Icon` | an icon button | `svgSource`, `title` (tooltip), `onClick`, `selected` |
| `Switch` | a segmented control | `value`, `onChange`, `options: [{value, label, svgSource}]` |
| `Flyout` | a button that opens a menu | `label`, `title`, `items: [{label, onClick, showUnsavedIndicator, checked, separatorBefore}]`, `showUnsavedIndicator` |

```ts
set([
  {
    type: 'Flyout',
    label: 'Scenes',
    title: 'Switch scene',
    items: scenes.map((s) => ({label: s.name, onClick: () => load(s)})),
  },
])
```

Flyout items can also set `checked` and `separatorBefore`. When an item defines `checked`, it shows a check column (`true` = ticked) and is announced as a menu checkbox; every item in that flyout then reserves the column so labels align. `separatorBefore: true` draws a divider above the item.

```ts
items: [
  {label: 'Grid', checked: showGrid, onClick: toggleGrid},
  {label: 'Axes', checked: showAxes, onClick: toggleAxes},
  {label: 'Reset view', separatorBefore: true, onClick: resetView},
]
```

A flyout's `label` is a **string**. Studio bundles its own React (19), separate
from your app's, so it can't render a React element your app created; an
untyped extension that passes one gets the `title` instead, with a console
warning.

## Rendering your own UI

Pane `mount` receives a plain DOM `node`. Render into it with anything,
including your app's own React (`createRoot(node).render(<MyPane />)`, unmounted
in the returned function). Studio's React never touches it.

## Concepts

- **Global toolbar** — top-left; extension controls sit after Studio's own
  capsule (Outline, Sequencer, Dock panels, Open in remote mode).
- **Panes** — docked panels: a `panes` entry defines a class, and
  `studio.createPane(class)` opens an instance, on top of the other panes.
  Set `defaultSize: {width, height}` (pixels) in the definition to choose its
  size; it then opens beside the outline.
- **Selection** — `studio.selection`, `studio.onSelectionChange(fn)` and
  `studio.setSelection([...])`, for gizmos tied to sheet objects.
- **Details buttons** — `studio.addDetailsButtons(target, buttons)` adds buttons
  for the selected object ([guide](./details-buttons.md)).
- **Edits** — `studio.transaction(({set}) => set(obj.props.x, 10))` (undoable);
  `studio.scrub()` for drags.

Study **`@unseenco/backstage/threejs/extension`**
(`packages/threejs/src/extension`) for a full example: viewport helpers, object
registry with `autoAddObject`, and orbit-mode selection sync.

## API

[Studio API](/api/backstage-studio): `IExtension`, `IStudio`, `ToolConfig` and
`PaneClassDefinition`.

Legacy step-by-step tutorials with screenshots lived on the old website; port
more examples here as the extension API stabilizes.
