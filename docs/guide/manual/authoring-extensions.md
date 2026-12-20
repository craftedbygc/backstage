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
an unmount function. Call `set()` again whenever the items change. Items are
`Icon`, `Switch` (a segmented control) or `Flyout` (a menu); see `ToolConfig`.
When hot-reloading, pass `studio.extend(extension, {reconfigure: true})`,
because registering the same `id` twice throws.

## Concepts

- **Global toolbar** — top-left; outline toggle plus extension icons.
- **Panes** — docked panels: a `panes` entry defines a class, and
  `studio.createPane(class)` opens an instance.
- **Selection** — `studio.selection`, `studio.onSelectionChange(fn)` and
  `studio.setSelection([...])`, for gizmos tied to sheet objects.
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
