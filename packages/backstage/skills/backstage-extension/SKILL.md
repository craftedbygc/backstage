---
name: backstage-extension
description: Write a Studio extension for @unseenco/backstage - toolbar buttons, switches and menus, docked panes, and tools that read or set Studio's selection. Use when a project wants custom editing UI inside Backstage Studio.
---

# Write a Backstage Studio extension

Read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` first. The guide is `dist/docs/guide/manual/authoring-extensions.md`. The types are `IExtension`, `IStudio`, `ToolConfig` and `PaneClassDefinition` in `dist/docs/api/backstage-studio.*.md`, and the source of truth is `dist/studio/index.d.ts`. The extension API is experimental, so check those types for the installed version rather than relying on memory.

## Steps

1. **Load it with Studio, in development only.** An extension imports `@unseenco/backstage/studio`, so it must sit in the same dev-only dynamic import as `studio.initialize()`. Call `studio.extend(extension)` after initialize. Use a unique `id`.

2. **Toolbars.** `toolbars: {global: (set, studio) => { set([...]); return () => {/* cleanup */} }}`. Call `set()` again whenever the items change. The function must return a cleanup function. Items are:
   - `{type: 'Icon', title, svgSource, onClick, selected?}`
   - `{type: 'Switch', value, onChange, options: [{value, label, svgSource}]}`
   - `{type: 'Flyout', label, items: [{label, onClick}]}`

3. **Panes.** `panes: [{class: 'my-pane', mount: ({paneId, node}) => { /* render into node */ return () => {/* unmount */} }}]`. Open one with `studio.createPane('my-pane')`, for example from a toolbar `onClick`. To persist pane state, use a sheet object rather than localStorage.

4. **Selection and edits.**
   - Read selection with `studio.selection` and `studio.onSelectionChange(fn)`, which returns an unsubscribe function. Set it with `studio.setSelection([...])`.
   - Change values with `studio.transaction(({set}) => set(obj.props.x, 10))`, which is undoable. For drags, use `studio.scrub()`.

5. **Buttons for one object.** `studio.addDetailsButtons(target, buttons)` adds buttons to the Details pane, with no extension needed. The guide is `dist/docs/guide/manual/details-buttons.md`.

6. **Hot reload.** Re-registering the same `id` throws unless you pass `studio.extend(ext, {reconfigure: true})`.

For a complete example, see `@unseenco/backstage/threejs/extension`: viewport toolbars, selection sync and an object registry (`dist/docs/guide/extensions/threejs.md`).

## Check

- Production bundles contain no extension or Studio code.
- Every toolbar function returns a cleanup function, and every pane `mount` returns an unmount function.
- The extension type-checks against `IExtension` from `@unseenco/backstage/studio`.
