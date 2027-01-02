---
name: backstage-extension
description: Add panels, controls and tools to a @unseenco/backstage project - Studio extensions (toolbar buttons, panes, selection tools), custom prop types with their own editors, and which to use instead when visitors of a public page need sliders or a control panel. Use when someone wants a new panel, pane, GUI or control for a prop.
---

# Add panels and controls to Backstage

Read `node_modules/@unseenco/backstage/dist/docs/AGENTS.md` first. The guide is `dist/docs/guide/extend/panes.md`. The types are `IExtension`, `IStudio`, `ToolConfig`, `PaneClassDefinition`, `IPane` and `IStudioPanes` in `dist/docs/api/backstage-studio.*.md`, and the source of truth is `dist/studio/index.d.ts`. The extension API is experimental, so check those types for the installed version rather than relying on memory.

## Which do you need?

- **Visitors of a public page change things:** not an extension. `controls([props])` from `@unseenco/backstage/controls`, shown with `<bs-panel>` from `@unseenco/backstage/controls/elements` (`dist/docs/guide/build/visitor-panel.md`) or inputs of your own (`dist/docs/guide/build/visitor-controls.md`, which compares the options). The rest of this skill doesn't apply.
- **People who edit want a simpler Studio:** no extension either. `studio.initialize({layout: 'single-pane'})` puts every object and its props in one pane (`dist/docs/guide/lite/single-pane.md`).
- **One prop needs its own control, or holds a new kind of value:** step 7.
- **Tools for people who edit in Studio:** toolbars and panes, below.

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

5. **Buttons for one object.** `studio.addDetailsButtons(target, buttons)` adds buttons to the bottom of the Details pane, with no extension needed. `after: obj.props.color` (or `before`) on a button puts it next to that prop. The guide is `dist/docs/guide/extend/details-buttons.md`.

6. **Hot reload.** Re-registering the same `id` throws unless you pass `studio.extend(ext, {reconfigure: true})`.

7. **A control for a prop.** `types.custom('acme/dial', {extends: types.number(0)})` in page code gives a built-in type its own control; with `default` and `sanitize` in place of `extends` it holds any JSON. `definePropEditor({type: 'acme/dial', mount({node, prop, signal}) {...}})` in `studio.extend({id, propEditors: [...]})` is the control: `prop.scrub()` while dragging, `prop.set()` at the end, `prop.onChange()` to follow undo and the playhead. Keep the type out of the file that imports Studio, because production needs it. Set `format`, which agents read before they write a value. The guide is `dist/docs/guide/extend/custom-props.md`.

For a complete example, see `@unseenco/backstage/threejs/extension`: viewport toolbars, selection sync and an object registry (`dist/docs/guide/integrations/three-js.md`).

## Check

- Production bundles contain no extension or Studio code.
- A prop with its own control still has its value on a page without Studio.
- Every toolbar function returns a cleanup function, and every pane cleans up what `signal` doesn't.
- What a person types or picks in a pane is still there after closing and opening it.
- The extension type-checks against `IExtension` from `@unseenco/backstage/studio`.
