---
name: backstage-extension
description: Write a Studio extension for @unseenco/backstage - toolbar buttons, switches and menus, panes, and tools that read or set Studio's selection. Use when a project wants custom editing UI inside Backstage Studio.
---

# Write a Backstage Studio extension

Read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` first. The guide is `dist/docs/guide/extend/panes.md`. The types are `IExtension`, `IStudio`, `ToolConfig`, `PaneClassDefinition`, `IPane` and `IStudioPanes` in `dist/docs/api/backstage-studio.*.md`, and the source of truth is `dist/studio/index.d.ts`. The extension API is experimental, so check those types for the installed version rather than relying on memory.

## Steps

1. **Load it with Studio, in development only.** An extension imports `@unseenco/backstage/studio`, so it must sit in the same dev-only dynamic import as `studio.initialize()`. Call `studio.extend(extension)` after initialize. Use a unique `id`.

2. **Toolbars.** `toolbars: {global: (set, studio) => { set([...]); return () => {/* cleanup */} }}`. Call `set()` again whenever the items change. The function must return a cleanup function. Items are:
   - `{type: 'Icon', title, svgSource, onClick, selected?}`
   - `{type: 'Switch', value, onChange, options: [{value, label, svgSource}]}`
   - `{type: 'Flyout', label, items: [{label, onClick, checked?, separatorBefore?}]}`
   - `{type: 'Pane', pane: 'my-pane'}`: opens and closes a pane, with the pane's own icon and title

3. **Panes.** Wrap each in `definePane()`, which types `pane.state` from `defaultState`:

   ```ts
   definePane({
     class: 'my-pane', // permanent id, 3 or more characters
     title: 'My pane',
     icon: '<svg>...</svg>',
     defaultState: {query: ''},
     mount({node, pane, signal}) {
       // Render into `node`. Optionally return a cleanup function; `signal` aborts on unmount.
     },
   })
   ```

   - Open one with a `Pane` toolbar item or `studio.panes.open('my-pane')`.
   - In docked mode panes sit in a side column, as tabs, which can be as narrow as 220px. Let the content wrap or scroll.
   - A pane is unmounted whenever it's off screen (closed, or behind another docked tab), and by hot reload and docking. Keep UI state that must survive in `pane.state` with `pane.setState({...})`, not in localStorage. Use a sheet object for values that belong to the project.
   - Look like Studio with the `bs-*` classes and `--studio-*` properties in the guide. To use the page's own CSS (Tailwind, CSS modules), set `styles: 'page'`.
   - Show an object's props with `studio.ui.renderProp(obj.props.x, element)`, one element per prop. It returns a function that removes it.

4. **Selection and edits.**
   - Read selection with `studio.selection` and `studio.onSelectionChange(fn)`, which returns an unsubscribe function. Set it with `studio.setSelection([...])`.
   - Change values with `studio.transaction(({set}) => set(obj.props.x, 10))`, which is undoable. For drags, use `studio.scrub()`. Both, and `studio.ui`, are in `dist/docs/guide/extend/scripting.md`.

5. **Buttons for one object.** `studio.addDetailsButtons(target, buttons)` adds buttons to the Details pane, with no extension needed. The guide is `dist/docs/guide/extend/details-buttons.md`.

6. **Hot reload.** Re-registering the same `id` throws unless you pass `studio.extend(ext, {reconfigure: true})`.

For a complete example, see `@unseenco/backstage/threejs/extension`: viewport toolbars, selection sync and an object registry (`dist/docs/guide/integrations/three-js.md`).

## Check

- Production bundles contain no extension or Studio code.
- Every toolbar function returns a cleanup function, and every pane cleans up what `signal` doesn't.
- What a person types or picks in a pane is still there after closing and opening it.
- The extension type-checks against `IExtension` from `@unseenco/backstage/studio`.
